import { createHash } from "node:crypto";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { DocFile } from "../domain/DocFile.js";

const execFileAsync = promisify(execFile);
import { DocSet, type UpdateResult } from "../domain/DocSet.js";
import { walkDir } from "../shared/walkDir.js";
import { retryWithBackoff } from "../shared/retry.js";
import type { DocIngestor } from "../domain/DocIngestor.js";
import type { DocNormaliser } from "../domain/DocNormaliser.js";
import { resolvePartials } from "../normaliser/resolvePartials.js";
import { resolveDocusaurusImports } from "../normaliser/resolveDocusaurusImports.js";
import { collectOrigins } from "./origins.js";
import type { DocSource, DocFormat } from "../domain/DocSource.js";

const FORMAT_VALUES: readonly DocFormat[] = ["html", "mdx", "markdown", "godoc", "txt"];
const UA = "docs-ssh/0.8 (freshness-check; +https://github.com/erfianugrah/docs-ssh)";
const HEAD_TIMEOUT = 10_000;
const HEAD_RETRIES = 2;

/** HEAD request with retry on network errors. Jittered exponential backoff. */
async function fetchHead(url: string): Promise<Response> {
  return retryWithBackoff(
    () =>
      fetch(url, {
        method: "HEAD",
        headers: { "User-Agent": UA },
        signal: AbortSignal.timeout(HEAD_TIMEOUT),
      }),
    { retries: HEAD_RETRIES },
  );
}

/** Returns true if the normaliser is a format converter (HTML→MD, MDX→MD) */
function isFormatConverter(n: DocNormaliser): boolean {
  return FORMAT_VALUES.some((f) => n.supportsFormat(f));
}

/**
 * Compute the markdown-adoption-rate change between two negotiation
 * snapshots. Returns null when either snapshot has no negotiated
 * pages (pure-HTML source on both sides — nothing to compare).
 */
function computeAdoptionDrift(
  prev: { markdown: number; html: number; fallback404: number; fallbackThin: number; fallbackLyingCt: number },
  curr: { markdown: number; html: number; fallback404: number; fallbackThin: number; fallbackLyingCt: number },
): { before: number; after: number; delta: number; direction: "up" | "down" } | null {
  const prevTotal =
    prev.markdown + prev.html + prev.fallback404 + prev.fallbackThin + prev.fallbackLyingCt;
  const currTotal =
    curr.markdown + curr.html + curr.fallback404 + curr.fallbackThin + curr.fallbackLyingCt;
  if (prevTotal === 0 || currTotal === 0) return null;
  const before = prev.markdown / prevTotal;
  const after = curr.markdown / currTotal;
  const delta = after - before;
  return { before, after, delta, direction: delta >= 0 ? "up" : "down" };
}

export interface UpdateDocSetsOptions {
  sources: readonly DocSource[];
  ingestors: readonly DocIngestor[];
  normalisers: readonly DocNormaliser[];
  outDir: string;
  workDir: string;
  /** Max parallel source fetches (default: 6) */
  concurrency?: number;
  /** Max age in seconds before re-checking freshness (default: 86400 = 24h, 0 = always refresh) */
  maxAge?: number;
  /**
   * Hard per-source deadline in milliseconds (default: 600_000 = 10 min).
   * Prevents a misbehaving upstream (retry storms, hung fetches) from
   * pinning the whole build. A source that exceeds its deadline is
   * reported as error and the next source continues.
   */
  sourceDeadline?: number;
  /**
   * Reject a fetch when the source's file count drops below this
   * fraction of the previous successful fetch's count. Default: 0.5
   * (i.e. a >50% drop trips an error). Set 0 to disable.
   * Catches silent upstream-format regressions like AWS dropping from
   * 10k+ pages to 4 when their llms.txt format changed.
   */
  regressionThreshold?: number;
  /**
   * Source names the regression guard skips for this run. For accepting a
   * deliberate count change, or recovering from a degraded baseline (a
   * stamp written by a broken fetch makes the fixed fetch read as growth).
   * Set from DOCS_REGRESSION_EXEMPT in src/index.ts.
   */
  regressionExempt?: ReadonlySet<string>;
  /**
   * Minimum file count per source. A fetch below it fails and the previous
   * copy stays: written, it would fail the docs gate on every later run too.
   */
  floors?: Readonly<Record<string, number>>;
}

export interface SourceResult {
  source: string;
  status: "ok" | "skipped" | "error";
  diff?: UpdateResult;
  version?: string;
  error?: string;
}

/**
 * Freshness verdict for a cached source. "unknown" means the remote
 * offered no comparable validators (or the check failed) - distinct
 * from "changed", which is a confirmed upstream difference.
 */
type FreshnessVerdict = "fresh" | "changed" | "unknown";

/** Persisted per-source freshness metadata. */
interface StampData {
  fetchedAt: string;
  etag?: string;
  lastModified?: string;
  gitSha?: string;
  /**
   * File count from the previous successful fetch. Used to detect
   * silent regressions when an upstream changes format (e.g. AWS
   * shifted .html → .md llms.txt URLs in 2026-04 and the fetcher
   * silently dropped from 10k+ to 4 files). The next run compares
   * its own count against this and errors out if the drop exceeds
   * a configurable threshold.
   */
  fileCount?: number;
  /**
   * sourceFingerprint() of the config that produced fileCount. When it
   * differs on the next fetch, the source was changed on purpose (more
   * PDFs, a wider urlPattern) and the size guard does not apply.
   */
  configHash?: string;
  /**
   * Content-negotiation outcome counts from the previous fetch.
   * Used to detect adoption-rate drift — e.g. an upstream disabling
   * its markdown converter would show as a sudden swing from
   * `markdown: 100%` to `markdown: 0%`. Only populated for HTTP
   * sources that went through page-by-page Accept negotiation.
   */
  negotiation?: {
    markdown: number;
    html: number;
    fallback404: number;
    fallbackThin: number;
    fallbackLyingCt: number;
    totalTokens: number;
  };
  /**
   * Path (relative to the source dir) -> public origin URL, captured on
   * the last successful fetch. Read back from the stamp to rebuild
   * `<outDir>/_origins.tsv` without re-fetching cached sources.
   */
  origins?: Record<string, string>;
}

/**
 * If the markdown-adoption rate changes by more than this fraction
 * between two successful fetches, log a warning. Catches upstream
 * regressions (zone owner disabled the toggle, CDN configuration
 * change, etc.) without false-firing on normal noise.
 */
const ADOPTION_DRIFT_THRESHOLD = 0.25;

/**
 * Application service: orchestrates fetching, normalising and writing all DocSets.
 *
 * Sources are processed in parallel batches (configurable concurrency).
 * Each source checks remote freshness before re-fetching:
 *   - Git: `git ls-remote` to compare HEAD SHA
 *   - HTTP: HEAD request on discoveryUrl to compare ETag/Last-Modified
 *   - Fallback: timestamp-based maxAge
 */
// ─── Progress display (Docker-pull style) ─────────────────────────

interface ProgressLine {
  name: string;
  status: string;
  icon: string;
}

type ConsoleLevel = "log" | "warn" | "error";
interface BufferedMessage {
  readonly level: ConsoleLevel;
  readonly args: readonly unknown[];
}

export interface BatchProgressOptions {
  /** Override TTY detection. Default: process.stdout.isTTY. */
  readonly isTTY?: boolean;
}

export class BatchProgress {
  private lines: ProgressLine[] = [];
  private isTTY: boolean;
  private rendered = false;
  // Populated in start() so the saved handlers reflect whatever console
  // bindings are live at batch-start time (matters for tests that stub
  // console before constructing the instance).
  private savedLog: typeof console.log = console.log;
  private savedWarn: typeof console.warn = console.warn;
  private savedError: typeof console.error = console.error;
  /**
   * Messages console.log/warn/error would have printed during the
   * batch. TTY runs buffer them to avoid shredding the progress
   * display; finish() replays them afterwards so nothing is lost.
   */
  private buffer: BufferedMessage[] = [];

  constructor(opts: BatchProgressOptions = {}) {
    this.isTTY = opts.isTTY ?? process.stdout.isTTY ?? false;
  }

  start(names: string[]) {
    this.lines = names.map((name) => ({ name, status: "waiting", icon: "○" }));
    this.buffer = [];
    if (this.isTTY) {
      // Capture the current console bindings so finish() can restore
      // them (not whatever was live at class construction time).
      this.savedLog = console.log;
      this.savedWarn = console.warn;
      this.savedError = console.error;
      // Redirect ingestor console output to a buffer so the progress
      // display isn't shredded. finish() replays the buffer afterwards.
      const capture = (level: ConsoleLevel) => (...args: unknown[]) => {
        this.buffer.push({ level, args });
      };
      console.log = capture("log");
      console.warn = capture("warn");
      console.error = capture("error");
      this.render();
    }
  }

  update(name: string, status: string) {
    const line = this.lines.find((l) => l.name === name);
    if (line) {
      line.status = status;
      line.icon = "◌";
    }
    if (this.isTTY) this.render();
  }

  done(name: string, status: string) {
    const line = this.lines.find((l) => l.name === name);
    if (line) {
      line.status = status;
      line.icon = "✓";
    }
    if (this.isTTY) this.render();
  }

  error(name: string, status: string) {
    const line = this.lines.find((l) => l.name === name);
    if (line) {
      line.status = status;
      line.icon = "✗";
    }
    if (this.isTTY) this.render();
  }

  finish() {
    if (this.isTTY) {
      console.log = this.savedLog;
      console.warn = this.savedWarn;
      console.error = this.savedError;
      // Flush buffered messages to the restored console.
      for (const { level, args } of this.buffer) {
        console[level](...args);
      }
    }
    this.buffer = [];
    this.rendered = false;
  }

  private render() {
    if (this.rendered) {
      process.stdout.write(`\x1b[${this.lines.length}A`);
    }
    for (const line of this.lines) {
      process.stdout.write(`\x1b[2K  ${line.icon} ${line.name.padEnd(22)} ${line.status}\n`);
    }
    this.rendered = true;
  }
}

// ─── Orchestrator ─────────────────────────────────────────────────

export class UpdateDocSets {
  private readonly concurrency: number;
  private readonly maxAge: number;
  private readonly sourceDeadline: number;
  private readonly regressionThreshold: number;

  constructor(private readonly opts: UpdateDocSetsOptions) {
    this.concurrency = opts.concurrency ?? 6;
    this.maxAge = opts.maxAge ?? 86400;
    this.sourceDeadline = opts.sourceDeadline ?? 600_000;
    this.regressionThreshold = opts.regressionThreshold ?? 0.5;
  }

  async run(): Promise<SourceResult[]> {
    const results: SourceResult[] = [];
    const total = this.opts.sources.length;

    for (let i = 0; i < total; i += this.concurrency) {
      const batch = this.opts.sources.slice(i, i + this.concurrency);
      const batchNum = Math.floor(i / this.concurrency) + 1;
      const totalBatches = Math.ceil(total / this.concurrency);

      const progress = new BatchProgress();
      console.log(`\nBatch ${batchNum}/${totalBatches}`);
      progress.start(batch.map((s) => s.name));

      const batchResults = await Promise.allSettled(
        batch.map((source) => this.withDeadline(source, progress)),
      );

      progress.finish();

      for (const result of batchResults) {
        if (result.status === "fulfilled") {
          results.push(result.value);
        } else {
          results.push({ source: "unknown", status: "error", error: String(result.reason) });
        }
      }
    }

    return results;
  }

  /**
   * Race processSource against a hard deadline so a pathological
   * upstream can't pin the build. On deadline expiry, an
   * AbortController is signalled so the in-flight ingestor (and any
   * fetches it has spawned) can release their handles promptly
   * instead of running until process exit.
   */
  private async withDeadline(source: DocSource, progress: BatchProgress): Promise<SourceResult> {
    let timer: NodeJS.Timeout | undefined;
    const controller = new AbortController();
    // Per-source override raises the ceiling for sources that are both
    // large and deliberately throttled (lower pageConcurrency), so the
    // gentler fetch isn't aborted before it can finish.
    const deadlineMs =
      source.deadlineMs && source.deadlineMs > 0 ? source.deadlineMs : this.sourceDeadline;
    const deadline = new Promise<SourceResult>((resolve) => {
      timer = setTimeout(() => {
        const msg = `source deadline exceeded (${deadlineMs}ms) — likely unresponsive upstream`;
        progress.error(source.name, msg.slice(0, 50));
        controller.abort(new Error(msg));
        resolve({ source: source.name, status: "error", error: msg });
      }, deadlineMs);
    });
    try {
      return await Promise.race([
        this.processSource(source, progress, controller.signal),
        deadline,
      ]);
    } finally {
      if (timer) clearTimeout(timer);
      // Settle any leftover async work tied to this source so it
      // can release fetch sockets / setTimeouts. Ingestors that
      // honour the signal stop their retry loops; those that don't
      // still respect the per-fetch timeout / overall process exit.
      controller.abort(new Error("source completed"));
    }
  }

  private async processSource(source: DocSource, progress: BatchProgress, signal?: AbortSignal): Promise<SourceResult> {
    const ingestor = this.opts.ingestors.find((i) => i.supports(source));
    if (!ingestor) {
      progress.error(source.name, "no ingestor");
      return {
        source: source.name,
        status: "error",
        error: `No ingestor found for source type "${source.type}"`,
      };
    }

    // Read the previous stamp once; freshness check and regression
    // guard both want it. Cheap (single file read) but a redundant
    // re-read here was masking the data flow between the two phases.
    const prevStamp = await this.readStamp(source.name);

    // ─── Refetch floor (per source, ignores maxAge) ───────────────
    if (source.minRefetchSeconds && prevStamp) {
      const ageMs = Date.now() - new Date(prevStamp.fetchedAt).getTime();
      if (ageMs < source.minRefetchSeconds * 1000) {
        const ageH = Math.round(ageMs / 3_600_000);
        const floorH = Math.round(source.minRefetchSeconds / 3600);
        console.log(`[${source.name}] refetch floor: cached ${ageH}h ago (floor ${floorH}h)`);
        progress.done(source.name, `cached (floor, ${ageH}h ago)`);
        return { source: source.name, status: "skipped" };
      }
    }

    // ─── Freshness check ──────────────────────────────────────────
    try {
      if (this.maxAge > 0 && prevStamp) {
        const ageMs = Date.now() - new Date(prevStamp.fetchedAt).getTime();
        if (ageMs < this.maxAge * 1000) {
          progress.update(source.name, "checking freshness…");
          const verdict = await this.checkRemoteFreshness(source, prevStamp);
          if (verdict === "fresh") {
            const mins = Math.round(ageMs / 60_000);
            progress.done(source.name, `cached (${mins}min ago)`);
            return { source: source.name, status: "skipped" };
          }
          if (verdict === "unknown") {
            // Cannot-determine is not changed: trust the cache for the
            // rest of the maxAge window instead of blindly re-scraping
            // validator-less sources every run.
            const ageH = Math.round(ageMs / 3_600_000);
            const windowH = Math.round(this.maxAge / 3600);
            console.log(
              `[${source.name}] no remote validators; trusting cache (age ${ageH}h of ${windowH}h window)`,
            );
            progress.done(source.name, `cached (unverifiable, ${ageH}h ago)`);
            return { source: source.name, status: "skipped" };
          }
          // "changed" -> a validator differed; fall through to full fetch.
        }
      }
    } catch {
      // Freshness check failed — proceed with full fetch
    }

    // ─── Fetch, normalise, write ──────────────────────────────────
    try {
      progress.update(source.name, "fetching…");
      const raw = await ingestor.ingest(source, this.opts.workDir, signal);

      progress.update(source.name, `normalising ${raw.size} files…`);
      const normalised = await this.normalise(raw);

      const floor = this.opts.floors?.[source.name] ?? 0;
      if (normalised.size < floor) {
        throw new Error(`below the floor: ${normalised.size} files, floor is ${floor}; the previous copy stays`);
      }

      // Regression guard: if this fetch's file count diverges from the
      // previous successful one by more than the configured ratio
      // (either direction), this is almost certainly an upstream
      // format change rather than a real content shift. Fail loudly so
      // a human investigates instead of writing a stamp that becomes
      // the new (degraded or duplicated) baseline.
      //
      // Symmetric on purpose: a >2× growth ("regression" reading it
      // both ways) is just as suspicious as a >50% shrink — both
      // signal upstream restructuring. Default threshold 0.5 → fail
      // on <50% or >200% of the prior count.
      const configHash = sourceFingerprint(source);
      const configChanged = prevStamp?.configHash !== undefined && prevStamp.configHash !== configHash;
      if (configChanged) console.log(`  [${source.name}] source config changed since last fetch; size guard skipped`);
      if (
        this.regressionThreshold > 0 &&
        !this.opts.regressionExempt?.has(source.name) &&
        !configChanged &&
        prevStamp?.fileCount &&
        prevStamp.fileCount > 0
      ) {
        const ratio = normalised.size / prevStamp.fileCount;
        const upperBound = 1 / this.regressionThreshold;
        if (ratio < this.regressionThreshold || ratio > upperBound) {
          const direction = ratio < this.regressionThreshold ? "shrink" : "growth";
          throw new Error(
            `regression (${direction}): ${normalised.size} files vs previous ${prevStamp.fileCount} ` +
              `(${(ratio * 100).toFixed(0)}% — accepted band ${(this.regressionThreshold * 100).toFixed(0)}%-${(upperBound * 100).toFixed(0)}%). ` +
              `Likely an upstream format change; investigate before accepting.`,
          );
        }
      }

      // Content-negotiation drift warning: compare current adoption
      // rate against the previous successful fetch. Sudden swings
      // usually indicate the upstream toggled `Markdown for Agents`
      // off (or vice versa) and are worth surfacing so the operator
      // can correlate any large diff with a CDN configuration change.
      if (prevStamp?.negotiation && normalised.negotiation) {
        const drift = computeAdoptionDrift(prevStamp.negotiation, normalised.negotiation);
        if (drift && Math.abs(drift.delta) > ADOPTION_DRIFT_THRESHOLD) {
          console.log(
            `  [${source.name}] markdown adoption ${drift.direction} ` +
              `${Math.round(drift.before * 100)}% → ${Math.round(drift.after * 100)}% ` +
              `(${drift.delta > 0 ? "+" : ""}${Math.round(drift.delta * 100)}pp)`,
          );
        }
      }

      progress.update(source.name, "writing…");
      const diff = await this.write(normalised);

      const stampData = await this.captureFreshness(source, normalised.version);
      stampData.fileCount = normalised.size;
      stampData.configHash = configHash;
      if (normalised.negotiation) {
        stampData.negotiation = { ...normalised.negotiation };
      }
      // Persisted per source so a later cached run can still rebuild the
      // merged _origins.tsv without re-fetching.
      stampData.origins = collectOrigins(normalised.files.values());
      await this.writeStamp(source.name, stampData);

      const summary = `+${diff.added} ~${diff.modified} -${diff.removed} =${diff.unchanged}`;
      progress.done(source.name, summary);

      return { source: source.name, status: "ok", diff, version: normalised.version };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      progress.error(source.name, message.slice(0, 50));
      return { source: source.name, status: "error", error: message };
    }
  }

  // ─── Remote freshness detection ─────────────────────────────────

  /**
   * Check if a source's remote content has changed since last fetch.
   * Tri-state: "fresh" (validator matches), "changed" (validator
   * differs - a real upstream change, always re-fetch), "unknown"
   * (no comparable validators, or the check itself failed).
   */
  private async checkRemoteFreshness(source: DocSource, stamp: StampData): Promise<FreshnessVerdict> {
    try {
      if (source.type === "git") {
        return await this.checkGitFreshnessVerdict(source, stamp);
      }
      return await this.checkHttpFreshnessVerdict(source, stamp);
    } catch {
      // Can't check -> unknown; the caller decides whether to trust the cache
      return "unknown";
    }
  }

  /** Boolean view of the git verdict: true only when verifiably fresh. */
  private async checkGitFreshness(source: DocSource, stamp: StampData): Promise<boolean> {
    return (await this.checkGitFreshnessVerdict(source, stamp)) === "fresh";
  }

  /** git ls-remote HEAD - compare SHA without cloning. Retries on transient network errors. */
  private async checkGitFreshnessVerdict(source: DocSource, stamp: StampData): Promise<FreshnessVerdict> {
    if (!stamp.gitSha) return "unknown";
    const { stdout } = await retryWithBackoff(
      () =>
        execFileAsync("git", ["ls-remote", source.url, "HEAD"], {
          timeout: 15_000,
        }),
      { retries: 2 },
    );
    // Output: "<full-40-char-sha>\tHEAD"
    const remoteSha = stdout.trim().split(/\s/)[0];
    if (!remoteSha) return "unknown";
    // Full-SHA equality. Legacy stamps stored a truncated --short SHA
    // (7-10 chars); tolerate those via prefix match so the cache doesn't
    // invalidate on upgrade. New stamps store full 40-char SHAs.
    if (remoteSha === stamp.gitSha) return "fresh";
    if (stamp.gitSha.length < 40 && remoteSha.startsWith(stamp.gitSha)) return "fresh";
    console.log(`[${source.name}] remote SHA changed: ${stamp.gitSha} → ${remoteSha}`);
    return "changed";
  }

  /** Boolean view of the http verdict: true only when verifiably fresh. */
  private async checkHttpFreshness(source: DocSource, stamp: StampData): Promise<boolean> {
    return (await this.checkHttpFreshnessVerdict(source, stamp)) === "fresh";
  }

  /** HEAD request on discoveryUrl - compare ETag / Last-Modified. Retries once on network error. */
  private async checkHttpFreshnessVerdict(source: DocSource, stamp: StampData): Promise<FreshnessVerdict> {
    const checkUrl = source.discoveryUrl ?? source.url;
    const res = await fetchHead(checkUrl);
    if (!res.ok) return "unknown";

    // ETag is the strongest signal
    const etag = res.headers.get("etag");
    if (etag && stamp.etag) {
      if (etag === stamp.etag) return "fresh";
      console.log(`[${source.name}] ETag changed`);
      return "changed";
    }

    // Last-Modified is next best
    const lastMod = res.headers.get("last-modified");
    if (lastMod && stamp.lastModified) {
      if (lastMod === stamp.lastModified) return "fresh";
      console.log(`[${source.name}] Last-Modified changed`);
      return "changed";
    }

    // No comparable headers -> can't determine
    return "unknown";
  }

  /** After a successful fetch, capture freshness metadata for next comparison. */
  private async captureFreshness(source: DocSource, gitVersion?: string): Promise<StampData> {
    const stamp: StampData = { fetchedAt: new Date().toISOString() };

    if (source.type === "git") {
      stamp.gitSha = gitVersion;
      return stamp;
    }

    // HTTP: HEAD the discovery URL to get ETag/Last-Modified
    try {
      const checkUrl = source.discoveryUrl ?? source.url;
      const res = await fetchHead(checkUrl);
      if (res.ok) {
        const etag = res.headers.get("etag");
        if (etag) stamp.etag = etag;
        const lastMod = res.headers.get("last-modified");
        if (lastMod) stamp.lastModified = lastMod;
      }
    } catch {
      // Non-fatal — stamp without HTTP headers still provides timestamp-based caching
    }

    return stamp;
  }

  // ─── Stamp file I/O ─────────────────────────────────────────────

  private stampPath(sourceName: string): string {
    return path.join(this.opts.outDir, sourceName, ".stamp.json");
  }

  private async readStamp(sourceName: string): Promise<StampData | null> {
    try {
      const raw = await fs.readFile(this.stampPath(sourceName), "utf-8");
      return JSON.parse(raw) as StampData;
    } catch {
      return null;
    }
  }

  private async writeStamp(sourceName: string, data: StampData): Promise<void> {
    const p = this.stampPath(sourceName);
    await fs.mkdir(path.dirname(p), { recursive: true });
    await fs.writeFile(p, JSON.stringify(data), "utf-8");
  }

  // ─── Normalisation pipeline (unchanged) ─────────────────────────

  private async normalise(set: DocSet): Promise<DocSet> {
    const normalised = new Map<string, DocFile>();
    // Pages dropped by a format converter (currently: HtmlNormaliser's
    // empty-conversion guard for RSC/SPA app shells). Tracked so the
    // fetch log surfaces silent content loss per source.
    const dropped: string[] = [];

    // Cross-file pre-pass: resolve Docusaurus `import` partials (inlines
    // content into host pages and drops `_*.mdx` files). Must run BEFORE
    // per-file normalisation so the inlined raw MDX is cleaned together
    // with its host page.
    let sourceFiles = set.source.resolveDocusaurusImports
      ? resolveDocusaurusImports(set.files)
      : set.files;

    // Cross-file pre-pass: inline `<$Partial>` transclusions and drop the
    // `_partials/**` fragments. Must run BEFORE per-file normalisation so the
    // inlined raw MDX is cleaned together with its host page.
    sourceFiles = set.source.resolvePartials
      ? resolvePartials(sourceFiles)
      : sourceFiles;

    for (const [, file] of sourceFiles) {
      let current: DocFile | null = file;

      // Pass 1: format-based normalisation (HTML→md, MDX→md).
      // Skipped when the ingestor already received content in the target
      // format (e.g. an upstream that honoured Accept: text/markdown — see
      // HttpIngestor.fetchPage). Pass 3 cleanup normalisers still run.
      const formatNormaliser = this.opts.normalisers.find((n) =>
        n.supportsFormat(set.source.format),
      );
      if (formatNormaliser && !current.preNormalised) {
        current = await formatNormaliser.normalise(current, set.source);
      }

      // Pass 2: extension-based fallback for format converters only.
      // Picks an MdxNormaliser/HtmlNormaliser by file extension when
      // the source's declared format didn't match any (e.g. an `.mdx`
      // file inside a `format: "markdown"` source).
      //
      // Must be restricted to format converters — otherwise on
      // markdown/openapi-format sources (no Pass 1 converter), Pass 2
      // would happily pick MarkdownCleaner via supports() and Pass 3
      // would then run it again, double-cleaning every file.
      if (current && !formatNormaliser) {
        const extNormaliser = this.opts.normalisers.find(
          (n) => isFormatConverter(n) && n.supports(current as DocFile),
        );
        if (extNormaliser) {
          current = await extNormaliser.normalise(current, set.source);
        }
      }

      // Pass 3: cleanup normalisers (MarkdownCleaner etc.) — runs on all .md files
      // Skip format converters (they already ran in pass 1/2) — identified by
      // supportsFormat returning true for any format.
      for (const cleaner of this.opts.normalisers) {
        if (!current) break;
        if (isFormatConverter(cleaner)) continue;
        if (cleaner.supports(current)) {
          current = await cleaner.normalise(current);
        }
      }

      if (!current) {
        dropped.push(file.path);
        continue;
      }
      normalised.set(current.path, current);
    }

    if (dropped.length > 0) {
      const shown = dropped.slice(0, 5).join(", ");
      const more = dropped.length > 5 ? ` (+${dropped.length - 5} more)` : "";
      console.warn(
        `  [${set.source.name}] dropped ${dropped.length} empty-conversion page(s): ${shown}${more}`,
      );
    }

    // Pass `negotiation` through — captured by the ingestor before
    // normalisation, must survive the new DocSet construction so the
    // stamp can persist it and drift detection has a baseline.
    return new DocSet(set.source, normalised, set.fetchedAt, set.version, set.negotiation);
  }

  // ─── Write to disk (unchanged) ──────────────────────────────────

  private async write(set: DocSet): Promise<UpdateResult> {
    const destDir = path.join(this.opts.outDir, set.id);

    // Load the previous state for diffing
    const previous = await this.loadPrevious(set.source.name, destDir);

    // Write all current files
    for (const [relativePath, file] of set.files) {
      const dest = path.join(destDir, relativePath);
      await fs.mkdir(path.dirname(dest), { recursive: true });
      await fs.writeFile(dest, file.content, "utf-8");
    }

    // Remove files that no longer exist
    if (previous) {
      for (const prevPath of previous.files.keys()) {
        if (!set.files.has(prevPath)) {
          const dest = path.join(destDir, prevPath);
          await fs.rm(dest, { force: true });
        }
      }
    }

    return previous ? set.diff(previous) : { added: set.size, modified: 0, removed: 0, unchanged: 0 };
  }

  private async loadPrevious(name: string, destDir: string): Promise<DocSet | null> {
    try {
      const files = new Map<string, DocFile>();
      await walkDir(destDir, destDir, files);
      const source = this.opts.sources.find((s) => s.name === name)!;
      return new DocSet(source, files);
    } catch {
      return null;
    }
  }
}

/**
 * Hash of the DocSource fields that decide WHAT gets fetched (urls, paths,
 * patterns, format...). Throughput and metadata knobs are left out so
 * tuning concurrency or a description does not disarm the size guard.
 */
const FINGERPRINT_SKIP = new Set([
  "name",
  "description",
  "tags",
  "pageConcurrency",
  "deadlineMs",
  "requestTimeoutMs",
  "minRefetchSeconds",
  "userAgent",
  "expectRedirects",
]);

export function sourceFingerprint(source: DocSource): string {
  const picked: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(source).sort(([a], [b]) => a.localeCompare(b))) {
    if (FINGERPRINT_SKIP.has(k) || v === undefined || typeof v === "function") continue;
    picked[k] = v;
  }
  return createHash("sha1").update(JSON.stringify(picked)).digest("hex").slice(0, 16);
}
