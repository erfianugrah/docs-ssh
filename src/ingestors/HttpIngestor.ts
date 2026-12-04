import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { zstdDecompressSync } from "node:zlib";
import { DocFile } from "../domain/DocFile.js";
import { DocSet, type NegotiationStats } from "../domain/DocSet.js";
import type { DocIngestor } from "../domain/DocIngestor.js";
import type { DocSource } from "../domain/DocSource.js";
import { unzipSync } from "fflate";
import { extractZipMember, safeMemberName, splitZipMember } from "./pdf-zip.js";
import { splitLlmsFull } from "./llms-splitter.js";
import { splitTexinfo } from "./info-splitter.js";
import { headingToSlug, pdftotextLayout, sectionToMarkdown, splitPdfText } from "./pdf-splitter.js";
import { convertOpenApiToMarkdown } from "./openapi-converter.js";
import { collectIncidentCodes, incidentToMarkdown } from "./statuspage-converter.js";
import {
  collectIncidentIds,
  incidentToMarkdown as incidentioToMarkdown,
  loadCarriedArchive,
  mergeCarriedArchive,
  type IncidentioDetail,
  type IncidentioList,
} from "./incidentio-converter.js";
import { walkDir } from "../shared/walkDir.js";
import {
  BULK_RETRIES,
  BULK_TIMEOUT,
  CONCURRENCY,
  NonRetryableHttpError,
  fetchBufferWithRetry,
  fetchWithRetry,
} from "./http-client.js";
import { discover } from "./discovery/index.js";

const MARKDOWN_EXTENSIONS = new Set(["md", "mdx"]);
const HTML_EXTENSIONS = new Set(["html"]);

/**
 * Accept header for page fetches. Per RFC 7231 §5.3.2, the q-value
 * fallback ensures spec-compliant servers return HTML when markdown
 * isn't available — single round trip in both cases. Non-compliant
 * servers ignore Accept and return HTML; we detect via Content-Type.
 *
 * Reference: https://acceptmarkdown.com/ and Cloudflare's
 * "Markdown for Agents" (developers.cloudflare.com/fundamentals/
 * reference/markdown-for-agents/).
 */
const PAGE_ACCEPT = "text/markdown, text/html;q=0.9";

/**
 * Below this length threshold a markdown response is treated as a
 * suspected over-stripped page — we retry forcing text/html. The unit
 * is JS string length (UTF-16 code units), not UTF-8 bytes; for ASCII
 * they are equal, for CJK content the threshold is effectively half
 * as restrictive (which is fine — short CJK pages still have ASCII
 * structure like `# `, `[…](…)`, code fences).
 *
 * Empirical floor: real markdown pages observed in probes were 2.2KB+
 * (~2.2k chars) even for stub-like index pages.
 */
const MIN_MARKDOWN_BODY = 256;

/**
 * Appends a source's urlSuffix (e.g. "/index.md" for Hugo markdown mirrors)
 * unless the URL already ends with it: silo's toc links /docs/index.md
 * itself, which became index.md/index.md and 404'd.
 */
export function applyUrlSuffix(url: string, suffix: string): string {
  const bare = url.replace(/\/$/, "");
  return bare.endsWith(suffix.replace(/^\//, "")) ? bare : bare + suffix;
}

/** Page failures below this count never fail a source (dead links). */
const MAJORITY_FAILURE_MIN = 20;

/**
 * Content-Type prefixes accepted as markdown. RFC 7763 standardises
 * only `text/markdown`. Cloudflare's "Markdown for Agents" uses that
 * form. `text/x-markdown` is the de facto pre-RFC variant. Some less
 * compliant origins emit `application/markdown` — honour it too;
 * downstream parsers care about body shape, not the bikeshed.
 *
 * Compared with `.startsWith()` after `toLowerCase()`, so trailing
 * parameters (`; charset=utf-8`) and capitalisation are handled.
 */
const MARKDOWN_CT_PREFIXES = [
  "text/markdown",
  "text/x-markdown",
  "application/markdown",
];

/**
 * Decode a response body. fetch's text() always decodes UTF-8, which turns
 * legacy Latin-1 pages with no charset label (planalto.gov.br) into U+FFFD.
 * A declared charset (Content-Type, then <meta> in the first 2 KB) wins;
 * otherwise bytes that are not valid UTF-8 decode as windows-1252, the HTML
 * standard's default for unlabelled legacy pages.
 */
export async function readBody(
  res: { text(): Promise<string>; arrayBuffer?(): Promise<ArrayBuffer> },
  contentType: string,
): Promise<string> {
  if (typeof res.arrayBuffer !== "function") return res.text();
  const bytes = new Uint8Array(await res.arrayBuffer());
  const declared =
    /charset\s*=\s*"?([\w-]+)/i.exec(contentType)?.[1] ??
    /<meta[^>]+charset\s*=\s*["']?([\w-]+)/i.exec(new TextDecoder("latin1").decode(bytes.subarray(0, 2048)))?.[1];
  if (declared) {
    try {
      return new TextDecoder(declared).decode(bytes);
    } catch {
      // Unknown label: fall through to the sniff.
    }
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/**
 * Heuristic check: does the response body look like HTML, even though
 * the Content-Type header claims markdown? Some origins mislabel —
 * the only signal we can fall back to is content shape. Checks the
 * first ~200 chars (after trim) for an HTML preamble. False negatives
 * are acceptable (worst case: Turndown runs unnecessarily on markdown,
 * skipped by the preNormalised flag); false positives would only fire
 * on markdown documents whose first non-whitespace bytes spell out
 * `<!doctype`, `<html`, `<head`, or `<body` — vanishingly unlikely
 * since `<` is rare unescaped in markdown source.
 */
function looksLikeHtml(body: string): boolean {
  const head = body.trimStart().slice(0, 200).toLowerCase();
  return (
    head.startsWith("<!doctype") ||
    head.startsWith("<html") ||
    head.startsWith("<head") ||
    head.startsWith("<body")
  );
}

/**
 * Fetch a content page with markdown content negotiation.
 *
 * Sends `Accept: text/markdown, text/html;q=0.9` and sniffs
 * `Content-Type` on the response. Routes the body to one of two
 * pipeline branches:
 *
 *   - `preNormalised: true`  — origin honoured Accept and returned
 *     `text/markdown`. Caller writes a `.md` file flagged so Pass 1
 *     of normalisation (format converters) is skipped.
 *
 *   - `preNormalised: false` — origin returned HTML (most common
 *     today). Existing pipeline runs HtmlNormaliser → Turndown.
 *
 * Defensive fallback: if a markdown response is suspiciously thin
 * (likely upstream stripped the page too aggressively), retry once
 * with `Accept: text/html` and use the HTML body if it is materially
 * larger.
 *
 * Throws on final non-2xx (consistent with the original page-fetch
 * loop). Retry/abort behaviour is delegated to fetchWithRetry.
 */
/**
 * Outcome marker used by per-source telemetry. Distinguishes which
 * branch of the negotiation produced the body so the ingester can log
 * adoption rate and fallback usage.
 */
type FetchOutcome =
  | "markdown" // origin honoured Accept and returned text/markdown
  | "html" // origin returned text/html (most common)
  | "fallback404" // 404/406 with markdown Accept → recovered via text/html
  | "fallbackThin" // markdown body suspiciously thin → swapped to text/html
  | "fallbackLyingCt"; // Content-Type said markdown but body was HTML

interface FetchPageResult {
  body: string;
  preNormalised: boolean;
  outcome: FetchOutcome;
  /** Final URL after redirects - the page a reader can actually open. */
  url: string;
  /** From Cloudflare's `x-markdown-tokens` header, if present. */
  tokens?: number;
}

async function fetchPage(
  url: string,
  signal?: AbortSignal,
  requestTimeoutMs?: number,
  skipMarkdownNegotiation?: boolean,
  userAgent?: string,
): Promise<FetchPageResult> {
  let res = await fetchWithRetry(url, undefined, requestTimeoutMs, signal, {
    Accept: skipMarkdownNegotiation ? "text/html" : PAGE_ACCEPT,
    // extraHeaders spread AFTER the shared UA inside fetchWithRetry, so
    // a per-source userAgent overrides it (gov legislation sites that
    // block the docs-ssh UA - see DocSource.userAgent).
    ...(userAgent ? { "User-Agent": userAgent } : {}),
  });
  let outcome: FetchOutcome = "html";

  // Broken-server fallback: some origins return 404/406 ONLY when the
  // markdown variant is requested, even though the spec requires falling
  // back to HTML via the q-weighted Accept. Verified in the wild on
  // turborepo's /docs/openapi/* pages — they 200 with no Accept header
  // but 404 with `Accept: text/markdown, text/html;q=0.9`. Retry once
  // forcing text/html to recover these pages. Skip when caller aborted —
  // avoids one wasted fetch when the signal fires between the initial
  // response and the fallback decision.
  //
  // No try/catch here — unlike the thin-body fallback below, the initial
  // markdown request did not yield usable content (it was a 404). If the
  // fallback also fails (network error, abort, post-retry 404), there is
  // nothing to return, so the error must propagate to the batch loop and
  // be recorded as a page failure.
  if ((res.status === 404 || res.status === 406) && !signal?.aborted) {
    const retry = await fetchWithRetry(url, undefined, requestTimeoutMs, signal, {
      Accept: "text/html",
    });
    if (retry.ok) {
      res = retry;
      outcome = "fallback404";
    }
  }

  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }

  const ct = (res.headers?.get?.("content-type") ?? "").toLowerCase();
  let isMarkdown = MARKDOWN_CT_PREFIXES.some((p) => ct.startsWith(p));
  const body = await readBody(res, ct);

  // Mislabelled Content-Type sniff: the header says markdown but the
  // body opens with HTML. We can't trust the negotiation in that case —
  // route through the HTML pipeline so Turndown runs. No extra fetch.
  if (isMarkdown && looksLikeHtml(body)) {
    isMarkdown = false;
    outcome = "fallbackLyingCt";
  } else if (isMarkdown && outcome === "html") {
    outcome = "markdown";
  }

  // Defensive guard: an origin honoured the Accept header but returned
  // near-empty markdown (over-eager pre-processing strips the body).
  // Retry forcing HTML; only switch if the fallback is materially larger
  // so we don't downgrade legitimately short markdown pages. Skip when
  // aborted (consistent with the broken-server fallback above).
  //
  // try/catch (asymmetric with the 404 fallback above): we already have
  // a successful response — just a thin one. If the HTML fallback fails
  // for any reason (network, abort, post-retry 5xx), we keep the thin
  // markdown rather than losing the page entirely. The "materially
  // larger" check (>2× body length) prevents accidentally swapping in
  // a similarly-thin HTML 404 page when both representations are empty.
  if (isMarkdown && body.length < MIN_MARKDOWN_BODY && !signal?.aborted) {
    try {
      const fallback = await fetchWithRetry(url, undefined, requestTimeoutMs, signal, {
        Accept: "text/html",
      });
      if (fallback.ok) {
        const fallbackBody = await readBody(fallback, (fallback.headers?.get?.("content-type") ?? "").toLowerCase());
        if (fallbackBody.length > body.length * 2) {
          return {
            body: fallbackBody,
            preNormalised: false,
            outcome: "fallbackThin",
            url: fallback.url || url,
          };
        }
      }
    } catch {
      // Fallback failed — keep the (thin) markdown response.
    }
  }

  // Cloudflare's `Markdown for Agents` annotates responses with the
  // estimated token count of the converted document. Useful for
  // operators tracking content-negotiation adoption.
  const tokenHeader = res.headers?.get?.("x-markdown-tokens");
  const tokens = tokenHeader ? parseInt(tokenHeader, 10) : NaN;

  return {
    body,
    preNormalised: isMarkdown,
    outcome,
    url: res.url || url,
    tokens: Number.isFinite(tokens) ? tokens : undefined,
  };
}

/**
 * Ingestor for HTTP doc sources.
 * Supports multiple fetch/discovery methods — see DiscoveryMethod type.
 */
export class HttpIngestor implements DocIngestor {
  readonly name = "HttpIngestor";

  supports(source: DocSource): boolean {
    return source.type === "http";
  }

  async ingest(source: DocSource, workDir: string, signal?: AbortSignal): Promise<DocSet> {
    // Tarball and llms-full are bulk fetches that return files directly
    if (source.discovery === "tarball" && source.discoveryUrl) {
      return this.ingestFromTarball(source, workDir, signal);
    }
    if (source.discovery === "texinfo" && source.discoveryUrl) {
      return this.ingestFromTexinfo(source, signal);
    }
    if (source.discovery === "pdf" && source.discoveryUrl) {
      return this.ingestFromPdf(source, signal);
    }
    if (source.discovery === "llms-full" && source.discoveryUrl) {
      return this.ingestFromLlmsFull(source, signal);
    }
    if (source.discovery === "openapi" && source.discoveryUrl) {
      return this.ingestFromOpenApi(source, signal);
    }
    if (source.discovery === "statuspage") {
      return this.ingestFromStatuspage(source, signal);
    }
    if (source.discovery === "incidentio") {
      return this.ingestFromIncidentio(source, signal);
    }

    // Everything else is URL-based: discover URLs, filter, fetch each page
    let urls: string[];

    if (source.urls.length > 0) {
      urls = [...source.urls];
    } else if (source.discovery !== "none" && source.discoveryUrl) {
      urls = await discover(source);
      console.log(`  [${source.name}] raw discovery: ${urls.length} URLs`);
      // Loud failure when discovery returns nothing. The previous quiet
      // behaviour caused the AWS source to silently drop from 10k+ files
      // to ~0 when upstream switched .html → .md in llms.txt — empty
      // DocSet writes a clean state and freshness keeps stale files.
      // Throwing here makes the source error out so it shows up in the
      // 'N failed' summary instead of pretending success.
      if (urls.length === 0) {
        throw new Error(
          `discovery returned 0 URLs for ${source.name} (method: ${source.discovery}, url: ${source.discoveryUrl}) — upstream format may have changed`,
        );
      }
    } else {
      urls = [source.url];
    }

    // Apply include filter
    if (source.urlPattern) {
      const re = new RegExp(source.urlPattern);
      urls = urls.filter((u) => re.test(u));
    }

    // Apply exclude filter
    if (source.urlExclude) {
      const re = new RegExp(source.urlExclude);
      urls = urls.filter((u) => !re.test(u));
    }

    // Append suffix
    if (source.urlSuffix) {
      urls = urls.map((u) => applyUrlSuffix(u, source.urlSuffix!));
    }

    // Deduplicate
    urls = [...new Set(urls)];

    // Discovery worked but the include/exclude filters matched nothing:
    // the upstream moved its docs (flyio, 2026-10: fly.io/docs -> docs.fly.io,
    // 694 sitemap URLs, 0 under the pattern). Same loud failure as the
    // 0-URL discovery case above.
    if (urls.length === 0) {
      throw new Error(
        `0 URLs left after urlPattern/urlExclude for ${source.name} (url: ${source.discoveryUrl ?? source.url}) - upstream may have moved its docs`,
      );
    }

    console.log(`  [${source.name}] fetching ${urls.length} pages…`);

    const files = new Map<string, DocFile>();
    const errors: string[] = [];
    // Per-source content-negotiation telemetry. Aggregated and logged
    // once at the end of the fetch so operators can see adoption rate
    // and which fallbacks (if any) fired.
    const outcomes: Record<FetchOutcome, number> = {
      markdown: 0,
      html: 0,
      fallback404: 0,
      fallbackThin: 0,
      fallbackLyingCt: 0,
    };
    let totalTokens = 0;

    // Per-source override lets rate-limit-prone large scrapes (e.g.
    // cloudflare-blog) throttle below the global 15-wide default so the
    // upstream's bot / rate limiter doesn't collapse the source to zero.
    const concurrency =
      source.pageConcurrency && source.pageConcurrency > 0 ? source.pageConcurrency : CONCURRENCY;
    for (let i = 0; i < urls.length; i += concurrency) {
      // Bail out between batches if the caller aborted (e.g. source
      // deadline expired). Saves concurrency × ~30s of wasted fetches.
      if (signal?.aborted) {
        throw new Error(`fetch aborted: ${signal.reason ?? "deadline exceeded"}`);
      }
      const batch = urls.slice(i, i + concurrency);
      const results = await Promise.allSettled(
        batch.map(async (url) => {
          const { body, preNormalised, outcome, url: finalUrl, tokens } = await fetchPage(
            url,
            signal,
            source.requestTimeoutMs,
            source.skipMarkdownNegotiation,
            source.userAgent,
          );
          let filePath = urlToPath(url, source.url);
          // urlToPath defaults trailing-slash URLs to `index.html` and
          // strips extensions to `.md`. When we received markdown
          // directly via content negotiation, the `.html` suffix is a
          // lie — the file body is markdown. Mirror what HtmlNormaliser
          // does at the end of Pass 1 (path.replace(/\.html$/, ".md"))
          // so cleanup normalisers (MarkdownCleaner) that gate on
          // file.extension === "md" can match.
          if (preNormalised && filePath.endsWith(".html")) {
            filePath = filePath.replace(/\.html$/, ".md");
          }
          return {
            file: new DocFile(filePath, body, {
              preNormalised,
              originUrl: waybackOriginal(url) ?? finalUrl,
            }),
            outcome,
            tokens,
          };
        }),
      );

      for (const result of results) {
        if (result.status === "fulfilled") {
          files.set(result.value.file.path, result.value.file);
          outcomes[result.value.outcome]++;
          if (result.value.tokens) totalTokens += result.value.tokens;
        } else {
          errors.push(result.reason?.message ?? String(result.reason));
        }
      }
    }

    if (files.size === 0 && errors.length > 0) {
      throw new Error(`HttpIngestor: all fetches failed. First error: ${errors[0]}`);
    }

    if (errors.length > 0) {
      console.warn(`  [${source.name}] ${errors.length} pages failed (${files.size} succeeded)`);
    }

    // Majority failure is a broken fetch, not a few dead links: a rate
    // limiter or an upstream rewrite. Writing it would ship a fraction of
    // the source (cloudflare-blog, 2026-10-05: 397 of 7934). Failing the
    // source keeps the previous copy instead.
    if (errors.length >= MAJORITY_FAILURE_MIN && errors.length > files.size) {
      throw new Error(
        `HttpIngestor: ${errors.length} of ${errors.length + files.size} pages failed for ${source.name}. First error: ${errors[0]}`,
      );
    }

    logNegotiationStats(source.name, files.size, outcomes, totalTokens);

    // `outcomes` (Record<FetchOutcome, number>) is structurally identical
    // to NegotiationStats sans `totalTokens` — keep them in lockstep so
    // there's no manual rename layer to drift.
    const negotiation: NegotiationStats = { ...outcomes, totalTokens };

    return new DocSet(source, files, new Date(), undefined, negotiation);
  }

  // ─── Tarball ────────────────────────────────────────────────────────

  private async ingestFromTarball(source: DocSource, workDir: string, signal?: AbortSignal): Promise<DocSet> {
    const extractDir = path.join(workDir, `${source.name}-tarball`);
    await fs.mkdir(extractDir, { recursive: true });

    console.log(`  [${source.name}] downloading tarball…`);
    // Download to a temp file first, then extract — avoids shell injection
    // from interpolating URLs into a shell pipeline.
    const buffer = await fetchBufferWithRetry(source.discoveryUrl!, BULK_RETRIES, BULK_TIMEOUT, signal);
    // zstd (Arch .pkg.tar.zst) is decompressed in-process: Node 22's zlib
    // has it, so the runner needs no zstd binary. Anything else is gzip.
    const isZstd = buffer.length >= 4 && buffer.readUInt32LE(0) === 0xfd2fb528;
    const tarballPath = path.join(workDir, `${source.name}.tar${isZstd ? "" : ".gz"}`);
    await fs.writeFile(tarballPath, isZstd ? zstdDecompressSync(buffer) : buffer);

    execFileSync("tar", [isZstd ? "-xf" : "-xzf", tarballPath, "-C", extractDir], {
      stdio: "pipe",
      timeout: 120_000,
    });

    // Clean up the temp tarball
    await fs.rm(tarballPath, { force: true });

    const files = new Map<string, DocFile>();
    // Bulk sources ship every page in one artifact. Without `publicUrl`
    // the best URL per file is the source's own site; a source whose
    // archive mirrors its URL scheme (arch-wiki-docs) maps each path.
    const root = source.rootPath ? path.join(extractDir, source.rootPath) : extractDir;
    await walkDir(root, root, files, {
      extensions: source.format === "html" ? HTML_EXTENSIONS : MARKDOWN_EXTENSIONS,
      originUrl: (rel) => source.publicUrl?.(rel) ?? bulkOrigin(source),
    });
    if (source.urlExclude) {
      const exclude = new RegExp(source.urlExclude);
      for (const [key, file] of files) {
        if (file.originUrl && exclude.test(file.originUrl)) files.delete(key);
      }
    }
    if (source.publicUrl && source.format === "html") {
      for (const [key, file] of files) {
        const content = rewriteArchiveLinks(file.content, key, source.rootPath ?? "", source.publicUrl);
        if (content !== file.content) files.set(key, file.withContent(content));
      }
    }

    console.log(`  [${source.name}] extracted ${files.size} files from tarball`);
    return new DocSet(source, files, new Date());
  }

  // ─── GNU info (texinfo manual) ────────────────────────────

  /**
   * Download a GNU info manual archive (e.g. `mysql-8.4.info.zip` from
   * downloads.mysql.com) and split it into per-node markdown. This is
   * the only mirror-able representation of the MySQL Reference Manual:
   * a single durable archive, no page-by-page HTML scraping.
   *
   * fflate (pure JS) handles the unzip so dev and the Alpine fetcher
   * stage behave identically without a system `unzip` dependency.
   */
  private async ingestFromTexinfo(source: DocSource, signal?: AbortSignal): Promise<DocSet> {
    console.log(`  [${source.name}] downloading info archive…`);
    const buffer = await fetchBufferWithRetry(
      source.discoveryUrl!,
      BULK_RETRIES,
      BULK_TIMEOUT,
      signal,
    ).catch((err) => {
      if (err instanceof NonRetryableHttpError && source.fallbackDiscoveryUrl) {
        console.log(
          `  [${source.name}] primary returned HTTP ${err.status}; trying fallback mirror`,
        );
        return fetchBufferWithRetry(source.fallbackDiscoveryUrl, BULK_RETRIES, BULK_TIMEOUT, signal);
      }
      throw err;
    });
    const zipBytes = new Uint8Array(buffer);
    const entries = unzipSync(zipBytes);
    // Pick the single `.info` entry (the archive contains exactly one).
    const infoName = Object.keys(entries).find((n) => n.endsWith(".info"));
    if (!infoName) {
      throw new Error(
        `info archive contained no .info file (entries: ${Object.keys(entries).join(", ")})`,
      );
    }
    const content = Buffer.from(entries[infoName]).toString("utf-8");
    console.log(`  [${source.name}] info: ${(content.length / 1024 / 1024).toFixed(1)} MB`);

    const files = new Map<string, DocFile>();
    const pages = splitTexinfo(content);
    for (const [filePath, pageContent] of pages) {
      if (source.urlPattern && !new RegExp(source.urlPattern).test(filePath)) continue;
      if (source.urlExclude && new RegExp(source.urlExclude).test(filePath)) continue;
      files.set(filePath, new DocFile(filePath, pageContent, { originUrl: bulkOrigin(source) }));
    }

    console.log(`  [${source.name}] split into ${files.size} pages`);
    return new DocSet(source, files, new Date());
  }

  // ─── PDF ──────────────────────────────────────────────────────────

  /**
   * Download one or more PDFs (space-separated discoveryUrl), extract
   * text via pdftotext -layout, split into per-section markdown pages.
   * Graceful fallback: if pdftotext is missing, fail with a clear message.
   */
  private async ingestFromPdf(source: DocSource, signal?: AbortSignal): Promise<DocSet> {
    // Verify pdftotext is available
    try {
      execFileSync("pdftotext", ["-v"], { timeout: 5000 });
    } catch {
      throw new Error(
        "pdftotext (poppler-utils) not found on PATH - install poppler-utils to fetch PDF sources",
      );
    }

    const urls = source.discoveryUrl!.split(/\s+/).filter(Boolean);
    console.log(`  [${source.name}] downloading ${urls.length} PDF(s)...`);

    const files = new Map<string, DocFile>();
    let totalPages = 0;
    // The source's userAgent reaches the PDF downloads too (a ua-filtered
    // vendor host, upstream-access.ts).
    const headers = source.userAgent ? { "User-Agent": source.userAgent } : undefined;
    // A multi-vendor source spans dozens of hosts: one PDF that fails (404,
    // block, an HTML page instead of the file) is skipped, and the source
    // fails only when the failures are not outnumbered by good PDFs, so the
    // previous copy survives a broad outage. check-sources still reports
    // every unreachable PDF.
    const failed: string[] = [];
    const usedDirs = new Set<string>();
    const zipCache = new Map<string, Buffer>();

    for (const pdfUrl of urls) {
      console.log(`  [${source.name}]   fetching ${pdfUrl}`);
      let buffer: Buffer;
      const zipEntry = splitZipMember(pdfUrl);
      try {
        if (zipEntry) {
          let zipBuf = zipCache.get(zipEntry.zipUrl);
          if (!zipBuf) {
            zipBuf = await fetchBufferWithRetry(zipEntry.zipUrl, BULK_RETRIES, BULK_TIMEOUT, signal, headers);
            zipCache.set(zipEntry.zipUrl, zipBuf);
          }
          buffer = extractZipMember(zipBuf, zipEntry.member);
        } else {
          buffer = await fetchBufferWithRetry(pdfUrl, BULK_RETRIES, BULK_TIMEOUT, signal, headers);
        }
        if (buffer.subarray(0, 5).toString("latin1") !== "%PDF-") {
          throw new Error(`not a PDF (starts ${JSON.stringify(buffer.subarray(0, 16).toString("latin1"))})`);
        }
      } catch (err) {
        if (signal?.aborted) throw err;
        const msg = `${err instanceof Error ? err.message : String(err)} (${pdfUrl})`;
        console.warn(`  [${source.name}]   skipped: ${msg}`);
        failed.push(msg);
        continue;
      }

      // Write to temp file - pdftotext needs a file path, not stdin
      const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "pdf-"));
      const tmpPdf = path.join(tmpDir, "input.pdf");
      try {
        await fs.writeFile(tmpPdf, buffer);
        let text: string;
        let pageCount: number;
        try {
          ({ text, pageCount } = pdftotextLayout(tmpPdf));
        } catch (err) {
          const msg = `pdftotext: ${err instanceof Error ? err.message.split("\n")[0] : String(err)} (${pdfUrl})`;
          console.warn(`  [${source.name}]   skipped: ${msg}`);
          failed.push(msg);
          continue;
        }
        console.log(
          `  [${source.name}]   ${(text.length / 1024).toFixed(0)} KB text, ${pageCount} pages`,
        );
        totalPages += pageCount;

        // A pinned Wayback capture cites the vendor's own URL; its last path
        // segment is the original filename either way.
        const citeUrl = waybackOriginal(pdfUrl) ?? pdfUrl;
        // A zip member is named like a PDF beside its archive.
        const pdfBasename =
          pdfDirName(zipEntry ? new URL(encodeURIComponent(safeMemberName(zipEntry.member)), zipEntry.zipUrl).href : citeUrl, usedDirs) ||
          source.name;
        const title = source.pdfTitles?.[pdfUrl] ?? source.description ?? pdfBasename;

        const sections = splitPdfText(text, title, citeUrl);
        console.log(`  [${source.name}]   ${sections.length} sections`);

        let secIdx = 0;
        for (const section of sections) {
          const slug = headingToSlug(section.heading) || `section-${String(secIdx).padStart(3, "0")}`;
          const filePath = `${pdfBasename}/${slug}.md`;
          if (source.urlPattern && !new RegExp(source.urlPattern).test(filePath)) continue;
          if (source.urlExclude && new RegExp(source.urlExclude).test(filePath)) continue;
          const md = sectionToMarkdown(section, title, citeUrl);
          files.set(filePath, new DocFile(filePath, md, { originUrl: citeUrl }));
          secIdx++;
        }
      } finally {
        await fs.rm(tmpDir, { recursive: true, force: true });
      }
    }

    if (failed.length > 0 && failed.length >= urls.length - failed.length) {
      throw new Error(`${failed.length}/${urls.length} PDF(s) failed: ${failed[0]}`);
    }
    console.log(
      `  [${source.name}] ${files.size} markdown files from ${urls.length - failed.length}/${urls.length} PDF(s), ${totalPages} pages`,
    );
    return new DocSet(source, files, new Date());
  }

  // ─── llms-full.txt ─────────────────────────────────────────────────

  private async ingestFromLlmsFull(source: DocSource, signal?: AbortSignal): Promise<DocSet> {
    console.log(`  [${source.name}] downloading llms-full.txt…`);
    const buffer = await fetchBufferWithRetry(source.discoveryUrl!, BULK_RETRIES, BULK_TIMEOUT, signal);
    const content = buffer.toString("utf-8");
    console.log(`  [${source.name}] llms-full.txt: ${(content.length / 1024 / 1024).toFixed(1)} MB`);

    // Split into per-page files using the separator pattern
    const files = new Map<string, DocFile>();
    // URL-carrying formats (Vercel, Mintlify) fill per-page origins.
    const pageOrigins = new Map<string, string>();
    const pages = splitLlmsFull(content, source.url, pageOrigins);

    for (const [filePath, pageContent] of pages) {
      // Apply include/exclude filters
      if (source.urlPattern && !new RegExp(source.urlPattern).test(filePath)) continue;
      if (source.urlExclude && new RegExp(source.urlExclude).test(filePath)) continue;
      files.set(
        filePath,
        new DocFile(filePath, pageContent, { originUrl: pageOrigins.get(filePath) ?? bulkOrigin(source) }),
      );
    }

    console.log(`  [${source.name}] split into ${files.size} pages`);
    return new DocSet(source, files, new Date());
  }
  // ─── OpenAPI spec ───────────────────────────────────────────────────

  private async ingestFromOpenApi(source: DocSource, signal?: AbortSignal): Promise<DocSet> {
    console.log(`  [${source.name}] downloading OpenAPI spec…`);
    const buffer = await fetchBufferWithRetry(source.discoveryUrl!, BULK_RETRIES, BULK_TIMEOUT, signal);
    const raw = buffer.toString("utf-8");
    console.log(`  [${source.name}] spec: ${(raw.length / 1024).toFixed(0)} KB`);

    const specFiles = convertOpenApiToMarkdown(raw, source.name);
    const files = new Map<string, DocFile>();
    for (const sf of specFiles) {
      files.set(sf.path, new DocFile(sf.path, sf.content, { originUrl: bulkOrigin(source) }));
    }

    console.log(`  [${source.name}] converted to ${files.size} markdown files`);
    return new DocSet(source, files, new Date());
  }

  // ─── Statuspage (Atlassian) ─────────────────────────────────────────

  private async ingestFromStatuspage(source: DocSource, signal?: AbortSignal): Promise<DocSet> {
    const base = source.url.replace(/\/$/, "");
    const fetchJson = async (url: string): Promise<unknown> => {
      const buffer = await fetchBufferWithRetry(url, BULK_RETRIES, BULK_TIMEOUT, signal);
      return JSON.parse(buffer.toString("utf-8"));
    };

    console.log(`  [${source.name}] paginating history.json...`);
    const codes = await collectIncidentCodes(base, fetchJson);
    console.log(`  [${source.name}] discovered ${codes.length} incident codes`);
    if (codes.length === 0) {
      throw new Error(
        `statuspage discovery returned 0 incidents for ${source.name} (${base}/history.json) - upstream format may have changed`,
      );
    }

    const files = new Map<string, DocFile>();
    const errors: string[] = [];
    const concurrency =
      source.pageConcurrency && source.pageConcurrency > 0 ? source.pageConcurrency : CONCURRENCY;
    for (let i = 0; i < codes.length; i += concurrency) {
      if (signal?.aborted) {
        throw new Error(`fetch aborted: ${signal.reason ?? "deadline exceeded"}`);
      }
      const batch = codes.slice(i, i + concurrency);
      const results = await Promise.allSettled(
        batch.map(async (code) => {
          const incident = await fetchJson(`${base}/incidents/${code}.json`);
          return incidentToMarkdown(incident as never, code, base);
        }),
      );
      for (const r of results) {
        if (r.status === "fulfilled") {
          const path = r.value.path;
          // One file per incident; the public page is /incidents/<code>.
          const code = path.replace(/^incidents\//, "").replace(/\.md$/, "");
          files.set(
            path,
            new DocFile(path, r.value.content, { originUrl: `${base}/incidents/${code}` }),
          );
        } else {
          errors.push(r.reason?.message ?? String(r.reason));
        }
      }
    }

    if (files.size === 0) {
      throw new Error(`HttpIngestor: all incident fetches failed. First error: ${errors[0]}`);
    }
    if (errors.length > 0) {
      console.warn(`  [${source.name}] ${errors.length} incidents failed (${files.size} succeeded)`);
    }
    console.log(`  [${source.name}] converted to ${files.size} markdown files`);
    return new DocSet(source, files, new Date());
  }

  // ─── incident.io ───────────────────────────────────────────────────

  /**
   * incident.io status pages (e.g. status.supabase.com): list incidents
   * via the proxy API and fetch each detail. The list is a rolling
   * ~3-month window with no paging, so older incidents must be carried
   * forward from the previous output dir - otherwise the mirror silently
   * shrinks and the regression guard (which compares against the
   * previous file count) would read the shrink as an upstream change.
   */
  private async ingestFromIncidentio(source: DocSource, signal?: AbortSignal): Promise<DocSet> {
    const base = source.url.replace(/\/$/, "");
    const host = new URL(base).host;
    const fetchJson = async (url: string): Promise<unknown> => {
      const buffer = await fetchBufferWithRetry(url, BULK_RETRIES, BULK_TIMEOUT, signal);
      return JSON.parse(buffer.toString("utf-8"));
    };

    console.log(`  [${source.name}] fetching incident list...`);
    const list = (await fetchJson(`${base}/proxy/${host}/incidents`)) as IncidentioList;
    const ids = collectIncidentIds(list);
    console.log(`  [${source.name}] discovered ${ids.length} incidents (rolling window)`);
    if (ids.length === 0) {
      throw new Error(
        `incidentio discovery returned 0 incidents for ${source.name} (${base}/proxy/${host}/incidents) - upstream format may have changed`,
      );
    }

    const files = new Map<string, DocFile>();
    const errors: string[] = [];
    const concurrency =
      source.pageConcurrency && source.pageConcurrency > 0 ? source.pageConcurrency : CONCURRENCY;
    for (let i = 0; i < ids.length; i += concurrency) {
      if (signal?.aborted) {
        throw new Error(`fetch aborted: ${signal.reason ?? "deadline exceeded"}`);
      }
      const batch = ids.slice(i, i + concurrency);
      const results = await Promise.allSettled(
        batch.map(async (id) => {
          const detail = (await fetchJson(`${base}/proxy/${host}/incidents/${id}`)) as IncidentioDetail;
          if (!detail.incident) {
            throw new Error(`incident ${id} detail has no "incident" key - upstream format may have changed`);
          }
          return incidentioToMarkdown(detail.incident, id, base);
        }),
      );
      for (const r of results) {
        if (r.status === "fulfilled") {
          const fpath = r.value.path;
          // One file per incident; the public page is /incidents/<id>.
          const id = fpath.replace(/^incidents\//, "").replace(/\.md$/, "");
          files.set(fpath, new DocFile(fpath, r.value.content, { originUrl: `${base}/incidents/${id}` }));
        } else {
          errors.push(r.reason?.message ?? String(r.reason));
        }
      }
    }

    if (files.size === 0) {
      throw new Error(`HttpIngestor: all incident fetches failed. First error: ${errors[0]}`);
    }
    if (errors.length > 0) {
      console.warn(`  [${source.name}] ${errors.length} incidents failed (${files.size} succeeded)`);
    }

    // Archive carry-forward: the proxy API only serves the rolling
    // window, so every older incident file from the previous output dir
    // must rejoin the set or it is deleted by UpdateDocSets.write().
    // Fresh wins on collision; origin URLs come from the previous stamp.
    const carried = await loadCarriedArchive(
      path.join(process.env.DOCS_OUT_DIR ?? path.join(process.cwd(), "docs"), source.name),
    );
    const { files: merged, carriedCount } = mergeCarriedArchive(files, carried);
    if (carriedCount > 0) {
      console.log(`  [${source.name}] carried forward ${carriedCount} archived file(s) from the previous output dir`);
    }

    console.log(`  [${source.name}] converted to ${merged.size - carriedCount} markdown files (+${carriedCount} carried)`);
    return new DocSet(source, merged, new Date());
  }
}


/**
 * Best-available origin URL for a bulk source (tarball / llms-full /
 * texinfo / openapi): all pages arrive in one artifact, so every file
 * maps to the source's own site URL. `source.url` is the docs site base
 * for these sources (discoveryUrl is the archive/spec endpoint, less
 * useful to a reader).
 */
/**
 * Rewrite archive-relative links between pages of an HTML dump to public
 * URLs. Inside the archive a page at `<rootPath>/QEMU.html` links
 * `../en/Libvirt.html`, which means nothing to a reader and which the link
 * graph cannot resolve (it climbs above the source root). Only `.html`
 * targets that land inside `rootPath` are rewritten; absolute, fragment-only
 * and asset links are left alone.
 */
export function rewriteArchiveLinks(
  html: string,
  relPath: string,
  rootPath: string,
  publicUrl: (rel: string) => string | undefined,
): string {
  const root = rootPath.replace(/\/+$/, "");
  const dir = path.posix.dirname(path.posix.join(root, relPath));
  return html.replace(/href="([^"]*)"/g, (whole, href: string) => {
    if (href === "" || href.startsWith("#") || href.startsWith("/") || /^[a-z][a-z0-9+.-]*:/i.test(href)) {
      return whole;
    }
    const hash = href.indexOf("#");
    const target = hash === -1 ? href : href.slice(0, hash);
    const fragment = hash === -1 ? "" : href.slice(hash);
    if (!target.endsWith(".html")) return whole;
    const resolved = path.posix.normalize(path.posix.join(dir, target));
    const prefix = root === "" ? "" : `${root}/`;
    if (!resolved.startsWith(prefix) || resolved.startsWith("../")) return whole;
    const url = publicUrl(resolved.slice(prefix.length));
    return url ? `href="${url}${fragment}"` : whole;
  });
}

function bulkOrigin(source: DocSource): string | undefined {
  const url = (source.url || source.discoveryUrl || "").trim();
  return url === "" ? undefined : url;
}

/**
 * The original URL inside a Wayback Machine raw capture
 * (`https://web.archive.org/web/<ts>id_/<original>`), else undefined.
 */
export function waybackOriginal(url: string): string | undefined {
  const m = url.match(/^https?:\/\/web\.archive\.org\/web\/\d+(?:id_|if_)?\/(https?:\/\/.+)$/);
  return m?.[1];
}

/**
 * Directory a PDF's section pages go in: the file name without `.pdf` (query
 * string dropped: LCSC copies carry `?productCode=`). Two PDFs of one source
 * with the same file name (MagnTek serves every MT910x variant as
 * MT9102.pdf) would overwrite each other, so a name already in `used` gets
 * the parent path segment in front, then a counter. Records the result.
 */
export function pdfDirName(citeUrl: string, used: Set<string>): string {
  let segs: string[];
  try {
    segs = new URL(citeUrl).pathname.split("/").filter(Boolean).map((s) => decodeURIComponent(s));
  } catch {
    segs = citeUrl.split("?")[0].split("/").filter(Boolean);
  }
  const base = (segs.at(-1) ?? "").replace(/\.pdf$/i, "");
  let name = base;
  if (used.has(name) && segs.length > 1) name = `${segs.at(-2)}-${base}`;
  for (let i = 2; used.has(name); i++) name = `${base}-${i}`;
  used.add(name);
  return name;
}

function urlToPath(url: string, baseUrl: string): string {
  // A pinned capture is pathed by the page it captured, host first, so it
  // reads like the live page (privacy-laws-* use these for WAF-walled hosts).
  const captured = waybackOriginal(url);
  if (captured) {
    const u = new URL(captured);
    url = `${u.host}${u.pathname}${u.search}`;
    baseUrl = "";
  }
  let relative = url;
  if (relative.startsWith(baseUrl)) {
    relative = relative.slice(baseUrl.length);
  } else {
    // Scheme-mismatch fallback: same host, different scheme (e.g.
    // nginx.org's sitemap lists http:// URLs for the https:// site).
    // Derive the path from the URL pathname so output paths stay clean
    // (`en/docs/x.html`) instead of embedding the full URL
    // (`http:/nginx.org/en/docs/x.html`). Only on exact host match -
    // cross-host URLs keep the raw-URL behaviour above.
    try {
      const u = new URL(url);
      if (u.host === new URL(baseUrl).host) relative = u.pathname;
    } catch {
      // Unparseable URL - keep the raw string.
    }
  }
  relative = relative.replace(/^\/+/, "").split("?")[0];
  // Cap BEFORE appending extensions so .md/.html survive the truncation.
  relative = relative.split("/").map(capSegmentBytes).join("/");
  if (!relative || relative.endsWith("/")) {
    relative = relative + "index.html";
  }
  if (!relative.endsWith(".md") && !relative.endsWith(".html")) {
    relative = relative + ".md";
  }
  return relative;
}

// Filesystems cap filenames at 255 BYTES; URL-encoded non-ASCII titles
// (e.g. Cyrillic wiki pages, ~9 bytes per char) blow past it and a
// single ENAMETOOLONG aborts the whole source's write. Cap each path
// segment, keeping an 8-char hash of the full segment for uniqueness.
const MAX_SEGMENT_BYTES = 200;

function capSegmentBytes(segment: string): string {
  if (Buffer.byteLength(segment, "utf8") <= MAX_SEGMENT_BYTES) return segment;
  const hash = createHash("md5").update(segment).digest("hex").slice(0, 8);
  const budget = MAX_SEGMENT_BYTES - 9; // "~" + hash
  let out = "";
  let bytes = 0;
  for (const ch of segment) {
    const n = Buffer.byteLength(ch, "utf8");
    if (bytes + n > budget) break;
    out += ch;
    bytes += n;
  }
  return `${out}~${hash}`;
}

/**
 * Log content-negotiation telemetry for a source. Stays silent when no
 * markdown was negotiated AND no fallback fired — pure HTML scraping
 * looks the same as before. Otherwise prints adoption rate, average
 * token count (when origin returned `x-markdown-tokens`), and counts
 * for each fallback branch that actually triggered.
 */
function logNegotiationStats(
  sourceName: string,
  totalSuccess: number,
  outcomes: Record<FetchOutcome, number>,
  totalTokens: number,
): void {
  const md = outcomes.markdown;
  const fb404 = outcomes.fallback404;
  const fbThin = outcomes.fallbackThin;
  const fbLying = outcomes.fallbackLyingCt;
  const anyFallback = fb404 + fbThin + fbLying;

  // Stay quiet when there's nothing interesting to report — keeps the
  // build log readable for the majority of sources that don't negotiate.
  if (md === 0 && anyFallback === 0) return;

  const parts: string[] = [];
  if (md > 0) {
    const pct = Math.round((md / totalSuccess) * 100);
    let chunk = `negotiated markdown for ${md}/${totalSuccess} pages (${pct}%)`;
    if (totalTokens > 0) {
      chunk += ` ~${Math.round(totalTokens / md)} tokens/page`;
    }
    parts.push(chunk);
  }
  if (fb404 > 0) parts.push(`${fb404} via HTML fallback (404)`);
  if (fbThin > 0) parts.push(`${fbThin} via HTML fallback (thin body)`);
  if (fbLying > 0) parts.push(`${fbLying} via HTML fallback (lying CT)`);

  console.log(`  [${sourceName}] ${parts.join(", ")}`);
}


