/**
 * Cheap per-source health probe: does each source's discovery path still
 * yield in-scope content, without a full fetch? Exercises the same code the
 * fetcher uses (discover(), the llms-full splitter, the OpenAPI converter)
 * so a pass here means the real fetch has something to work with.
 *
 *   git      clone --depth 1 --filter=blob:none --no-checkout, then count
 *            files under `paths` with ls-tree (trees only, no blobs)
 *   rsync    rsync --list-only on the module
 *   http     bulk methods (llms-full, openapi, tarball, texinfo): GET the
 *            discovery URL and, where cheap, split/convert it and count;
 *            URL methods (sitemap, toc, llms-txt, rss, mediawiki, dokuwiki):
 *            run discovery, apply urlPattern/urlExclude, count, then fetch
 *            a few sample pages
 *
 * fail = the fetch would produce nothing or error (dead URL, 0 in-scope
 * URLs, repo gone, empty paths). warn = degraded but usable (some sample
 * pages fail, discovery redirects to another host, probe timed out).
 * Catches the 2026-10-05 class of breakage (flyio moved hosts, a spec URL
 * 404ing, a repo going private) before the nightly build hits it.
 */
import { execFile } from "node:child_process";
import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import { promisify } from "node:util";
import type { UpstreamAccess } from "../application/upstream-access.js";
import type { DocSource } from "../domain/DocSource.js";
import { discover } from "../ingestors/discovery/index.js";
import { applyUrlSuffix } from "../ingestors/HttpIngestor.js";
import { UA } from "../ingestors/http-client.js";
import { splitLlmsFull } from "../ingestors/llms-splitter.js";
import { convertOpenApiToMarkdown } from "../ingestors/openapi-converter.js";
import { NO_PAGE_URLS } from "./source-floors.js";

const execFileAsync = promisify(execFile);

/** "tolerated" is assigned by the CLI for TOLERATED_MISSING sources. */
export type CheckStatus = "ok" | "warn" | "fail" | "tolerated";

export interface CheckResult {
  name: string;
  /** git | rsync | http:<discovery> */
  method: string;
  status: CheckStatus;
  /** In-scope files/URLs/pages found, when the probe can count them. */
  count?: number;
  detail: string;
  ms: number;
}

const HTTP_TIMEOUT = 30_000;
const BULK_TIMEOUT = 120_000;
const SAMPLE_PAGES = 3;

/** Host of a URL, or "" when unparsable. */
export function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return "";
  }
}

/** Applies a source's include/exclude/suffix rules the way HttpIngestor does. */
export function filterUrls(source: DocSource, urls: readonly string[]): string[] {
  let out = [...urls];
  if (source.urlPattern) {
    const re = new RegExp(source.urlPattern);
    out = out.filter((u) => re.test(u));
  }
  if (source.urlExclude) {
    const re = new RegExp(source.urlExclude);
    out = out.filter((u) => !re.test(u));
  }
  if (source.urlSuffix) out = out.map((u) => applyUrlSuffix(u, source.urlSuffix!));
  return [...new Set(out)];
}

/** Evenly spaced picks so samples span the URL list, not just its head. */
export function pickSamples<T>(items: readonly T[], n: number): T[] {
  if (items.length <= n) return [...items];
  const step = items.length / n;
  return Array.from({ length: n }, (_, i) => items[Math.floor(i * step)]);
}

/**
 * 429 and 5xx are worth one retry: rate limits and origin blips (ubuntu.com
 * 500'd one sample page on 2026-10-21, 200 minutes later). A 5xx that
 * persists through the retry is still reported.
 */
export function isTransientStatus(status: number): boolean {
  return status === 429 || status >= 500;
}

/**
 * Hosts shared by several sources get their requests serialised so the
 * daily all-source probe does not burst them: four sources pin
 * web.archive.org captures, and archive.org 429s concurrent hits.
 */
const SERIAL_HOSTS = new Set(["web.archive.org"]);
const hostQueues = new Map<string, Promise<unknown>>();

function serialised<T>(url: string, fn: () => Promise<T>): Promise<T> {
  const host = hostOf(url);
  if (!SERIAL_HOSTS.has(host)) return fn();
  const prev = hostQueues.get(host) ?? Promise.resolve();
  const next = prev.catch(() => undefined).then(fn);
  hostQueues.set(host, next);
  return next;
}

async function get(url: string, source: DocSource, timeout = HTTP_TIMEOUT): Promise<Response> {
  return serialised(url, () => getOnce(url, source, timeout));
}

/**
 * GET with one retry after 5s on a network-level error (refused, reset,
 * DNS) or a transient status (isTransientStatus). Other HTTP error statuses
 * are returned, not retried: those are the signal. archive.org refuses and
 * 429s bursts briefly.
 */
async function getOnce(url: string, source: DocSource, timeout: number): Promise<Response> {
  const once = () =>
    fetch(url, {
      headers: { "User-Agent": source.userAgent ?? UA },
      signal: AbortSignal.timeout(timeout),
      redirect: "follow",
    });
  try {
    const res = await once();
    if (!isTransientStatus(res.status)) return res;
    await res.body?.cancel();
  } catch {
    // network error: fall through to the single retry
  }
  await new Promise((r) => setTimeout(r, SERIAL_HOSTS.has(hostOf(url)) ? 15_000 : 5_000));
  return once();
}

function redirectNote(requested: string, res: Response): string {
  const from = hostOf(requested);
  const to = hostOf(res.url || requested);
  return to && from && to !== from ? `redirects to ${to}` : "";
}

async function checkGit(source: DocSource): Promise<Omit<CheckResult, "name" | "ms">> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "srccheck-"));
  // A deleted or private GitHub repo answers with an auth prompt; with no
  // TTY that hangs or fails slowly. Fail fast instead.
  const env = { ...process.env, GIT_TERMINAL_PROMPT: "0", GIT_ASKPASS: "true" };
  try {
    await execFileAsync(
      "git",
      ["clone", "--quiet", "--depth", "1", "--filter=blob:none", "--no-checkout", source.url, dir],
      { env, timeout: 180_000, maxBuffer: 16 << 20 },
    );
    const paths = source.paths.length > 0 ? [...source.paths] : ["."];
    const { stdout } = await execFileAsync("git", ["-C", dir, "ls-tree", "-r", "--name-only", "HEAD", "--", ...paths], {
      env,
      timeout: 60_000,
      maxBuffer: 256 << 20,
    });
    const files = stdout.split("\n").filter(Boolean);
    const missing = paths.filter((p) => p !== "." && !files.some((f) => f === p || f.startsWith(p.replace(/\/$/, "") + "/")));
    if (files.length === 0) {
      return { method: "git", status: "fail", count: 0, detail: `no files under ${paths.join(", ")}` };
    }
    if (missing.length > 0) {
      return { method: "git", status: "warn", count: files.length, detail: `paths gone: ${missing.join(", ")}` };
    }
    return { method: "git", status: "ok", count: files.length, detail: `${files.length} files` };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const line = msg.split("\n").find((l) => /fatal|error|timed out|killed/i.test(l)) ?? msg.split("\n")[0];
    return { method: "git", status: "fail", detail: line.trim().slice(0, 200) };
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

async function checkRsync(source: DocSource): Promise<Omit<CheckResult, "name" | "ms">> {
  try {
    const { stdout } = await execFileAsync("rsync", ["--list-only", "--no-motd", `${source.url}/`], {
      timeout: 120_000,
      maxBuffer: 64 << 20,
    });
    const entries = stdout.split("\n").filter((l) => l.trim() && !/\s\.$/.test(l));
    if (entries.length === 0) return { method: "rsync", status: "fail", count: 0, detail: "module lists no files" };
    return { method: "rsync", status: "ok", count: entries.length, detail: `${entries.length} entries` };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/ENOENT/.test(msg)) return { method: "rsync", status: "warn", detail: "rsync not installed on this host" };
    return { method: "rsync", status: "fail", detail: msg.split("\n")[0].slice(0, 200) };
  }
}

async function checkBulk(source: DocSource, method: string): Promise<Omit<CheckResult, "name" | "ms">> {
  const url = source.discoveryUrl!;
  const res = await get(url, source, BULK_TIMEOUT);
  if (!res.ok) {
    await res.body?.cancel();
    if (source.fallbackDiscoveryUrl) {
      const fb = await get(source.fallbackDiscoveryUrl, source, BULK_TIMEOUT);
      await fb.body?.cancel();
      // A configured fallback mirror working is the designed path (mysql:
      // Oracle's CDN 403s our IPs), not degradation.
      if (fb.ok) return { method, status: "ok", detail: `primary HTTP ${res.status}, fallback mirror ok` };
      // archive.org rate-limiting the probe says nothing about the capture
      // (check-sources 364/368 went red on mysql's while the runner fetched
      // it fine minutes later): noted, not counted, as for sample pages.
      if (isUncounted(fb.status, source.fallbackDiscoveryUrl)) {
        return {
          method,
          status: "ok",
          detail: `primary HTTP ${res.status}, fallback HTTP ${fb.status} (rate limit, not counted)`,
        };
      }
    }
    return { method, status: "fail", detail: `HTTP ${res.status} for ${url}` };
  }
  const note = source.expectRedirects ? "" : redirectNote(url, res);
  const ctype = res.headers.get("content-type") ?? "";
  if (source.discovery === "llms-full") {
    const origins = new Map<string, string>();
    const pages = splitLlmsFull(await res.text(), source.url, origins);
    let count = 0;
    let withUrl = 0;
    for (const p of pages.keys()) {
      if (source.urlPattern && !new RegExp(source.urlPattern).test(p)) continue;
      if (source.urlExclude && new RegExp(source.urlExclude).test(p)) continue;
      count++;
      if (origins.has(p)) withUrl++;
    }
    if (count === 0) return { method, status: "fail", count, detail: "llms-full split into 0 in-scope pages" };
    const lost =
      withUrl < count / 2 && !NO_PAGE_URLS.includes(source.name)
        ? `only ${withUrl} pages have their own URL (new marker in the dump? see llms-splitter.ts)`
        : "";
    return {
      method,
      status: note || lost ? "warn" : "ok",
      count,
      detail: [`${count} pages`, note, lost].filter(Boolean).join("; "),
    };
  }
  if (source.discovery === "openapi") {
    const text = await res.text();
    let count = 0;
    try {
      count = convertOpenApiToMarkdown(text, source.name).length;
    } catch (err) {
      return { method, status: "fail", detail: `spec does not convert: ${String(err).slice(0, 150)}` };
    }
    if (count === 0) return { method, status: "fail", count, detail: "spec converted to 0 files" };
    return { method, status: note ? "warn" : "ok", count, detail: [`${count} files`, note].filter(Boolean).join("; ") };
  }
  // tarball / texinfo: existence and type only, the archive can be large.
  await res.body?.cancel();
  if (ctype.includes("text/html")) {
    return { method, status: "fail", detail: `got an HTML page (${ctype}), expected an archive` };
  }
  return { method, status: note ? "warn" : "ok", detail: [`HTTP 200 ${ctype}`.trim(), note].filter(Boolean).join("; ") };
}

/**
 * A sample response that survived the retry but says nothing about drift in
 * the source: a SERIAL_HOSTS archive rate-limiting the probe (CI saw
 * web.archive.org 429 a pinned capture that fetches fine) or an origin 5xx
 * (ubuntu.com 500'd a different sample page on two runs in a row while
 * the nightly fetch, with its multi-retry backoff, got all 255 pages).
 */
export function isUncounted(status: number, url: string): boolean {
  return (status === 429 && SERIAL_HOSTS.has(hostOf(url))) || status >= 500;
}

/** A Wayback raw capture pinned to a timestamp: immutable content. */
export function isPinnedCapture(url: string): boolean {
  return /^https:\/\/web\.archive\.org\/web\/\d{14}id_\//.test(url);
}

/**
 * A 4xx served by ANOTHER host on a source whose pages redirect away by
 * design (expectRedirects: planet-postgres RSS items land on each blog). It
 * is that one blog blocking bots, not the source breaking: cybertec's
 * Cloudflare 403s Node fetch with any UA (check-sources 237/241/245,
 * 2026-11-16). Counted like a 5xx: noted, not a warn; all samples blocked
 * still fails.
 */
export function isForeignBlock(expectRedirects: boolean, requested: string, finalUrl: string, status: number): boolean {
  return expectRedirects && status >= 400 && status < 500 && !!finalUrl && hostOf(finalUrl) !== hostOf(requested);
}

/**
 * Verdict over the sample pages: no sample fetched = fail, whether the
 * misses were hard failures or uncounted ones; any hard failure = warn.
 */
export function samplesStatus(samples: number, failures: number, uncounted: number): CheckStatus {
  if (samples > 0 && failures + uncounted >= samples) return "fail";
  return failures > 0 ? "warn" : "ok";
}

async function checkPdf(source: DocSource, method: string): Promise<Omit<CheckResult, "name" | "ms">> {
  const urls = source.discoveryUrl!.split(/\s+/).filter(Boolean);
  // Pinned Wayback captures are immutable: like checkPages, do not turn archive
  // availability into a health signal (the serialised queue plus archive.org
  // dropping connections warned the daily run on 2-7 of 62 captures a night).
  // The nightly fetch tolerates a failed PDF and SOURCE_FLOORS catches an outage.
  const pinned = urls.filter(isPinnedCapture);
  // A zip member entry (`<zip>#<member>`, pdf-zip.ts) probes its archive once.
  const live = [...new Set(urls.filter((u) => !isPinnedCapture(u)).map((u) => u.split("#")[0]))];
  const pinnedNote = pinned.length > 0 ? `${pinned.length} pinned capture(s) not fetched` : "";
  if (live.length === 0) {
    return { method, status: "ok", count: urls.length, detail: `${pinnedNote}; probe skipped` };
  }
  const failures: string[] = [];
  // No HTTP answer at all (connect timeout, reset). On a source that reaches
  // its other PDFs this is one host's bad minute, not drift: noted, not a
  // warn (arterychip.com 12-19/20, download.gigadevice.com 12-21).
  const unreachable: string[] = [];
  const results: string[] = [];
  await Promise.all(
    live.map(async (u) => {
      try {
        const res = await get(u, source, BULK_TIMEOUT);
        await res.body?.cancel();
        if (res.ok) {
          results.push(`HTTP ${res.status} ${res.headers.get("content-type") ?? "?"}`);
        } else {
          failures.push(`HTTP ${res.status} ${u}`);
        }
      } catch (err) {
        const code = (err as { cause?: { code?: string } }).cause?.code;
        unreachable.push(`${err instanceof Error ? err.message : String(err)}${code ? ` ${code}` : ""} ${u}`.slice(0, 160));
      }
    }),
  );
  const missed = failures.length + unreachable.length;
  if (missed === live.length) {
    return { method, status: "fail", count: urls.length, detail: `all ${live.length} live PDF(s) failed: ${failures[0] ?? unreachable[0]}` };
  }
  if (failures.length > 0) {
    return { method, status: "warn", count: urls.length, detail: `${live.length - missed}/${live.length} live reachable, ${missed} failed: ${failures[0]}` };
  }
  const unreachableNote = unreachable.length > 0 ? `${unreachable.length} unreachable, not counted: ${unreachable[0]}` : "";
  return { method, status: "ok", count: urls.length, detail: [`${results.length} live PDF(s): ${results.join(", ")}`, unreachableNote, pinnedNote].filter(Boolean).join("; ") };
}

async function checkPages(source: DocSource, method: string, urls: string[]): Promise<Omit<CheckResult, "name" | "ms">> {
  // A serialised archive queue can outlast the per-source probe deadline.
  // Pinned captures cannot drift, so do not turn archive availability into a
  // source-health signal; mixed sources still exercise their live pages.
  const liveUrls = urls.filter((u) => !SERIAL_HOSTS.has(hostOf(u)));
  if (liveUrls.length === 0 && urls.every(isPinnedCapture)) {
    return { method, status: "ok", count: urls.length, detail: `${urls.length} pinned captures; sample fetch skipped` };
  }
  const samples = pickSamples(liveUrls.length > 0 ? liveUrls : urls, SAMPLE_PAGES);
  const failures: string[] = [];
  const uncounted: string[] = [];
  const redirects = new Set<string>();
  await Promise.all(
    samples.map(async (u) => {
      try {
        const res = await get(u, source);
        await res.body?.cancel();
        if (isUncounted(res.status, u) || isForeignBlock(!!source.expectRedirects, u, res.url, res.status)) uncounted.push(`HTTP ${res.status} ${res.url || u}`);
        else if (!res.ok) failures.push(`HTTP ${res.status} ${u}`);
        const note = redirectNote(u, res);
        if (note && !source.expectRedirects) redirects.add(note);
      } catch (err) {
        const msg = `${err instanceof Error ? err.message : String(err)} ${u}`.slice(0, 160);
        // archive.org drops connections under load like it 429s: noise.
        (SERIAL_HOSTS.has(hostOf(u)) ? uncounted : failures).push(msg);
      }
    }),
  );
  const notes = [`${urls.length} URLs`, ...redirects];
  const status = samplesStatus(samples.length, failures.length, uncounted.length);
  if (status === "fail") {
    return { method, status, count: urls.length, detail: `all ${samples.length} sample pages failed: ${failures[0] ?? uncounted[0]}` };
  }
  if (uncounted.length > 0) notes.push(`${uncounted.length} sample(s) rate-limited, 5xx or blocked by a foreign host, not counted: ${uncounted[0]}`);
  if (failures.length > 0) {
    notes.push(`${failures.length}/${samples.length} samples failed: ${failures[0]}`);
    return { method, status: "warn", count: urls.length, detail: notes.join("; ") };
  }
  return { method, status: redirects.size > 0 ? "warn" : "ok", count: urls.length, detail: notes.join("; ") };
}

async function checkHttp(source: DocSource): Promise<Omit<CheckResult, "name" | "ms">> {
  const method = `http:${source.discovery}`;
  if (["llms-full", "openapi", "tarball", "texinfo", "pdf"].includes(source.discovery) && source.discoveryUrl) {
    if (source.discovery === "pdf") {
      return checkPdf(source, method);
    }
    return checkBulk(source, method);
  }
  if (source.discovery === "statuspage") {
    const url = `${source.url.replace(/\/$/, "")}/history.json`;
    const res = await get(url, source);
    await res.body?.cancel();
    return res.ok
      ? { method, status: "ok", detail: "history.json reachable" }
      : { method, status: "fail", detail: `HTTP ${res.status} for ${url}` };
  }
  if (source.discovery === "incidentio") {
    const base = source.url.replace(/\/$/, "");
    const url = `${base}/proxy/${hostOf(base)}/incidents`;
    const res = await get(url, source);
    if (!res.ok) {
      await res.body?.cancel();
      return { method, status: "fail", detail: `HTTP ${res.status} for ${url}` };
    }
    let incidents: { incidents?: unknown[] } | null = null;
    try {
      incidents = (await res.json()) as { incidents?: unknown[] };
    } catch (err) {
      return {
        method,
        status: "fail",
        detail: `incident list is not JSON: ${err instanceof Error ? err.message : String(err)}`.slice(0, 200),
      };
    }
    const list = incidents && Array.isArray(incidents.incidents) ? incidents.incidents : [];
    if (list.length === 0) {
      return { method, status: "fail", count: 0, detail: `incident list returned 0 incidents for ${url}` };
    }
    return { method, status: "ok", count: list.length, detail: `${list.length} incidents (rolling window)` };
  }
  let urls: string[];
  if (source.urls.length > 0) {
    urls = [...source.urls];
  } else if (source.discovery !== "none" && source.discoveryUrl) {
    urls = await discover(source);
    if (urls.length === 0) return { method, status: "fail", count: 0, detail: `discovery returned 0 URLs (${source.discoveryUrl})` };
  } else {
    urls = [source.url];
  }
  const filtered = filterUrls(source, urls);
  if (filtered.length === 0) {
    return { method, status: "fail", count: 0, detail: `${urls.length} discovered, 0 left after urlPattern/urlExclude` };
  }
  return checkPages(source, method, filtered);
}

/** Probe ceiling for one source: the CLI default, or the source's build
 *  deadline when that is longer. A source given a long deadlineMs is slow on
 *  purpose (throttled or a slow host); a probe cut off well before the build
 *  would be is a false alarm (openwrt.org at ~20 s per index page, 2026-10-27). */
export function probeTimeoutMs(source: DocSource, defaultMs: number): number {
  return Math.max(defaultMs, source.deadlineMs ?? 0);
}

/** Probes one source; never throws. `timeoutMs` bounds the whole probe. */
export async function checkSource(source: DocSource, timeoutMs = 300_000): Promise<CheckResult> {
  const t0 = Date.now();
  const probe =
    source.type === "git" ? checkGit(source) : source.type === "rsync" ? checkRsync(source) : checkHttp(source);
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<Omit<CheckResult, "name" | "ms">>((resolve) => {
    timer = setTimeout(
      () => resolve({ method: source.type, status: "warn", detail: `probe timed out after ${timeoutMs / 1000}s` }),
      timeoutMs,
    );
  });
  try {
    const r = await Promise.race([probe, timeout]);
    return { name: source.name, ...r, ms: Date.now() - t0 };
  } catch (err) {
    const msg = err instanceof Error ? `${err.message}${err.cause ? ` (${String(err.cause)})` : ""}` : String(err);
    return { name: source.name, method: source.type, status: "fail", detail: msg.slice(0, 200), ms: Date.now() - t0 };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Re-requests a registered upstream block (src/application/upstream-access.ts)
 * the way it refused us: the fetcher UA, plus `Accept: text/markdown` for a
 * header filter. HTTP 200 means the block lifted and the entry is stale
 * (warn); anything else, a 202 challenge page or a stall included, confirms
 * it (ok). No retry: a block that answers once is worth a look.
 */
export async function checkUpstream(host: string, entry: UpstreamAccess, timeoutMs = 20_000): Promise<CheckResult> {
  const t0 = Date.now();
  const name = `upstream:${host}`;
  const method = `upstream:${entry.status}`;
  if (!entry.probe) return { name, method, status: "ok", detail: "no probe URL", ms: 0 };
  const headers: Record<string, string> = { "User-Agent": UA };
  if (entry.status === "header-filtered") headers.Accept = "text/markdown, text/html;q=0.9";
  try {
    const res = await fetch(entry.probe, { headers, signal: AbortSignal.timeout(timeoutMs), redirect: "follow" });
    const readBody = entry.challengeMarker !== undefined && res.status === 200;
    const body = readBody ? await res.text() : "";
    if (!readBody) await res.body?.cancel();
    if (entry.challengeMarker && body.includes(entry.challengeMarker)) {
      return { name, method, status: "ok", detail: `still ${entry.status}: HTTP 200 challenge page`, ms: Date.now() - t0 };
    }
    if (res.status === 200) {
      return {
        name,
        method,
        status: "warn",
        detail: `block lifted? HTTP 200 for ${entry.probe} (recorded ${entry.status} since ${entry.since}): re-check and update upstream-access.ts`,
        ms: Date.now() - t0,
      };
    }
    return { name, method, status: "ok", detail: `still ${entry.status}: HTTP ${res.status}`, ms: Date.now() - t0 };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { name, method, status: "ok", detail: `still ${entry.status}: ${msg}`.slice(0, 200), ms: Date.now() - t0 };
  }
}
