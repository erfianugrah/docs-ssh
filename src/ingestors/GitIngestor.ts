import * as fs from "node:fs/promises";
import * as path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { DocFile } from "../domain/DocFile.js";

const execFileAsync = promisify(execFile);
import { DocSet } from "../domain/DocSet.js";
import type { DocIngestor } from "../domain/DocIngestor.js";
import type { DocSource } from "../domain/DocSource.js";
import { walkDir } from "../shared/walkDir.js";
import { retryWithBackoff, type RetryOptions } from "../shared/retry.js";
import { convertOpenApiToMarkdown } from "./openapi-converter.js";
import { convertAsciiDocTree } from "./asciidoc-converter.js";
import { convertTrashGuides } from "./trash-guides-converter.js";
import { convertSvdToMarkdown } from "./svd-converter.js";
import { convertRstTree } from "./rst-converter.js";
import { repoBrowseUrl } from "../shared/origin-url.js";

const MARKDOWN_EXTENSIONS = new Set(["md", "mdx", "markdown"]);
const GO_EXTENSIONS = new Set(["go"]);
// txt-format git sources (nvapi-headers, penguinburner-src): source
// files served as fenced text via TxtNormaliser. .txt first (ietf-rfc
// parity), .h for the NVAPI SDK headers, .py/.cpp for PenguinBurner's
// hidden-NVAPI reference code (DocFile path keeps its extension).
// kicad_dru/toml: KiCad custom design-rule files and their capability
// tables (kicad-druid-src); cue: Vector component reference.
const TXT_EXTENSIONS = new Set(["txt", "h", "py", "cpp", "kicad_dru", "toml", "cue"]);
// html-format git sources (nuvoton-m480-bsp): checked-in Doxygen HTML
// trees, walked as .html and converted by HtmlNormaliser in pass 1 (which
// also rewrites the path suffix .html -> .md).
const HTML_EXTENSIONS = new Set(["html", "htm"]);
const OPENAPI_FILENAMES = new Set(["openapi.yaml", "openapi.json", "swagger.yaml", "swagger.json"]);

/**
 * Generated-file patterns to skip when ingesting Go source.
 *   - *_test.go        : test code, not API surface
 *   - z*.go            : kohya/miekg-style generated files (no useful comments)
 *   - *.pb.go          : protobuf-generated
 *   - *_string.go      : stringer-generated
 *   - *_generate.go    : not generated, but `go run *_generate.go` source
 *                       for generators — typically gnarly templates,
 *                       skip them too
 */
const GO_SKIP_FILENAME_PATTERNS: readonly RegExp[] = [
  /_test\.go$/,
  /^z[a-z_0-9]*\.go$/,
  /\.pb\.go$/,
  /_string\.go$/,
  /_generate\.go$/,
];

function shouldSkipGoFile(name: string): boolean {
  return GO_SKIP_FILENAME_PATTERNS.some((re) => re.test(name));
}

/** Timeout for heavy git operations (clone, pull) */
const GIT_CLONE_TIMEOUT = 120_000;
/** Timeout for lightweight git operations (checkout, sparse-checkout, rev-parse) */
const GIT_FAST_TIMEOUT = 30_000;

/** Default retry options for network-dependent git commands (clone, pull). */
const DEFAULT_RETRY_OPTS: RetryOptions = { retries: 2, base: 1000 };

/**
 * Ingestor for git-based doc sources.
 * Uses sparse-checkout to fetch only the required paths,
 * keeping clone size small. Network-dependent operations (clone, pull)
 * are wrapped in retryWithBackoff to tolerate transient failures.
 */
export class GitIngestor implements DocIngestor {
  readonly name = "GitIngestor";
  private readonly retryOpts: RetryOptions;

  constructor(retryOpts: RetryOptions = DEFAULT_RETRY_OPTS) {
    this.retryOpts = retryOpts;
  }

  supports(source: DocSource): boolean {
    return source.type === "git";
  }

  async ingest(source: DocSource, workDir: string, signal?: AbortSignal): Promise<DocSet> {
    const cloneDir = path.join(workDir, source.name);
    // Surface abort between sub-steps. execFileAsync's `signal` option
    // can also kill in-flight git processes, but checking here gives us
    // bail-out points between clone/sparse-checkout/checkout/rev-parse.
    const checkAbort = () => {
      if (signal?.aborted) {
        throw new Error(`git ingest aborted: ${signal.reason ?? "deadline exceeded"}`);
      }
    };
    checkAbort();

    await this.syncClone(source, cloneDir);

    // Get current HEAD SHA for versioning.
    // Use full 40-char SHA (not --short) so freshness checks in
    // UpdateDocSets.checkGitFreshness can compare byte-for-byte against
    // `git ls-remote` output. --short auto-disambiguates to 7-10 chars
    // for large repos, which never matches a sliced remote SHA.
    let version: string | undefined;
    try {
      version = (await execFileAsync("git", ["rev-parse", "HEAD"], {
        cwd: cloneDir,
        timeout: GIT_FAST_TIMEOUT,
      })).stdout.trim();
    } catch {
      // non-fatal
    }

    // Current branch name, for forge browse URLs that need a real ref
    // (Gitea/Forgejo/Codeberg) rather than "HEAD". Non-fatal: falls back
    // to HEAD in the URL builder.
    let branch: string | undefined;
    try {
      const head = (await execFileAsync("git", ["rev-parse", "--abbrev-ref", "HEAD"], {
        cwd: cloneDir,
        timeout: GIT_FAST_TIMEOUT,
      })).stdout.trim();
      if (head && head !== "HEAD") branch = head;
    } catch {
      // non-fatal
    }

    // ─── openapi-dir: multi-spec conversion from a git repo ──────────
    if (source.discovery === "openapi-dir" && source.format === "openapi") {
      return this.ingestOpenApiDir(source, cloneDir, version);
    }

    // ─── adoc: Antora AsciiDoc tree → markdown (e.g. Debezium) ───────
    if (source.format === "adoc") {
      return this.ingestAsciiDoc(source, cloneDir, version);
    }

    // ─── svd: CMSIS register-map files → per-peripheral markdown ────
    if (source.format === "svd") {
      return this.ingestSvd(source, cloneDir, version, branch);
    }

    // ─── trash-guides: resolve MkDocs jinja/snippet/macro directives ──
    if (source.resolveTrashGuides) {
      return this.ingestTrashGuides(source, cloneDir, version);
    }

    // ─── rst: reStructuredText → markdown via Python/docutils ────────
    if (source.format === "rst") {
      return this.ingestRstDocs(source, cloneDir, version);
    }

    // Determine which directories to scan
    const scanRoots =
      source.paths.length > 0
        ? source.paths.map((p) => path.join(cloneDir, p))
        : [cloneDir];

    // Build a path transformer that strips the rootPath prefix and
    // normalizes .markdown / .html.markdown extensions → .md
    const rootPath = source.rootPath;
    const pathTransform = (relativePath: string) => {
      if (rootPath) {
        const prefix = rootPath.endsWith("/") ? rootPath : rootPath + "/";
        if (relativePath.startsWith(prefix)) relativePath = relativePath.slice(prefix.length);
      }
      return relativePath.replace(/(?:\.html)?\.markdown$/, ".md");
    };

    const files = new Map<string, DocFile>();

    // Public origin URL per file, from the original repo path (before the
    // rootPath strip / extension rewrite below). The source's own
    // `publicUrl` override wins; otherwise the forge browse URL.
    const originUrl = (repoRelPath: string): string | undefined =>
      source.publicUrl?.(repoRelPath) ?? repoBrowseUrl(source.url, repoRelPath, branch);

    // godoc sources walk .go files (excluding tests and generated
    // code); txt sources walk code/text files for fenced serving;
    // html sources walk checked-in .html (Doxygen trees); everything
    // else walks markdown.
    const isGodoc = source.format === "godoc";
    const isTxt = source.format === "txt";
    const isHtml = source.format === "html";
    const walkExtensions = isGodoc
      ? GO_EXTENSIONS
      : isTxt
        ? new Set([...TXT_EXTENSIONS, ...(source.txtExtensions ?? [])])
        : isHtml
          ? HTML_EXTENSIONS
          : MARKDOWN_EXTENSIONS;
    const walkSkipFile = isGodoc ? shouldSkipGoFile : undefined;

    for (const root of scanRoots) {
      const rootExists = await exists(root);
      if (!rootExists) continue;
      await walkDir(root, cloneDir, files, {
        extensions: walkExtensions,
        skipFile: walkSkipFile,
        pathTransform,
        originUrl,
      });
    }

    return new DocSet(source, files, new Date(), version);
  }

  // ─── Clone and update ────────────────────────────────────

  /** Bring `cloneDir` up to date with `source.url` and check out its paths. */
  private async syncClone(source: DocSource, cloneDir: string): Promise<void> {
    // The dir must both exist AND be a real git repo: a clone killed
    // mid-way leaves a non-repo dir, which clone() wipes.
    if (!(await exists(path.join(cloneDir, ".git")))) {
      await this.clone(source, cloneDir);
    } else if ((await originUrlOf(cloneDir)) !== source.url) {
      console.log(`  [${source.name}] source url changed, cloning anew`);
      await this.replaceClone(source, cloneDir);
    } else {
      try {
        await retryWithBackoff(
          () =>
            execFileAsync("git", ["pull", "--rebase"], {
              cwd: cloneDir,
              timeout: GIT_CLONE_TIMEOUT,
            }),
          {
            ...this.retryOpts,
            onRetry: (_a, err, delay) => {
              const msg = err instanceof Error ? err.message.split("\n")[0] : String(err);
              console.warn(`  [retry] git pull ${source.name} → ${msg}, waiting ${Math.round(delay)}ms...`);
            },
          },
        );
      } catch (err) {
        if (!(await upstreamBranchGone(cloneDir))) throw err;
        console.log(`  [${source.name}] branch gone upstream, cloning anew`);
        await this.replaceClone(source, cloneDir);
      }
    }
    await checkoutPaths(source, cloneDir);
  }

  private async clone(source: DocSource, dir: string): Promise<void> {
    const sparseArgs =
      source.paths.length > 0
        ? ["--depth", "1", "--no-checkout", "--filter=blob:none"]
        : ["--depth", "1"];
    await retryWithBackoff(
      async () => {
        // Also between attempts: git refuses a non-empty destination.
        await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
        return execFileAsync("git", ["clone", ...sparseArgs, source.url, dir], {
          timeout: GIT_CLONE_TIMEOUT,
        });
      },
      {
        ...this.retryOpts,
        onRetry: (_a, err, delay) => {
          const msg = err instanceof Error ? err.message.split("\n")[0] : String(err);
          console.warn(`  [retry] git clone ${source.url} → ${msg}, waiting ${Math.round(delay)}ms...`);
        },
      },
    );
  }

  /** Clone beside the old one and swap only once the new clone is complete. */
  private async replaceClone(source: DocSource, cloneDir: string): Promise<void> {
    const fresh = `${cloneDir}.new`;
    const old = `${cloneDir}.old`;
    try {
      await this.clone(source, fresh);
      await checkoutPaths(source, fresh);
    } catch (err) {
      await fs.rm(fresh, { recursive: true, force: true });
      throw err;
    }
    await fs.rm(old, { recursive: true, force: true });
    await fs.rename(cloneDir, old);
    await fs.rename(fresh, cloneDir);
    await fs.rm(old, { recursive: true, force: true });
  }

  // ─── RST (reStructuredText) ingestion ────────────────────

  /**
   * Batch-convert a tree of .rst files to markdown via Python/docutils.
   * The source's `paths` already restrict the sparse checkout to the
   * docs directory; `rootPath` determines which subtree within the
   * checkout maps to corpus paths. See rst-converter.ts.
   */
  private async ingestRstDocs(
    source: DocSource,
    cloneDir: string,
    version: string | undefined,
  ): Promise<DocSet> {
    const rstDir = source.rootPath
      ? path.join(cloneDir, source.rootPath)
      : cloneDir;

    const converted = await convertRstTree(rstDir);
    if (converted.length === 0) {
      throw new Error(
        `GitIngestor: rst conversion produced 0 pages for ${source.name}`,
      );
    }
    const files = new Map<string, DocFile>();
    for (const cf of converted) {
      files.set(cf.path, new DocFile(cf.path, cf.content));
    }
    console.log(
      `  [${source.name}] converted ${files.size} RST pages`,
    );
    return new DocSet(source, files, new Date(), version);
  }

  // ─── AsciiDoc (Antora) ingestion ──────────────────────────

  /**
   * Convert an Antora AsciiDoc documentation component to markdown. The
   * component root (the dir containing `antora.yml`) is `rootPath`
   * within the clone. Output paths are relative to the component's
   * `modules/ROOT/pages` dir. See `asciidoc-converter.ts` for why this
   * is an ingestor-side structural transform rather than a normaliser.
   */
  private async ingestAsciiDoc(
    source: DocSource,
    cloneDir: string,
    version: string | undefined,
  ): Promise<DocSet> {
    const componentRoot = source.rootPath
      ? path.join(cloneDir, source.rootPath)
      : cloneDir;
    const converted = await convertAsciiDocTree(componentRoot);
    if (converted.length === 0) {
      throw new Error(`GitIngestor: asciidoc conversion produced 0 pages for ${source.name}`);
    }
    const files = new Map<string, DocFile>();
    for (const cf of converted) {
      files.set(cf.path, new DocFile(cf.path, cf.content));
    }
    console.log(`  [${source.name}] converted ${files.size} AsciiDoc pages`);
    return new DocSet(source, files, new Date(), version);
  }

  // ─── TRaSH-Guides directive resolution ────────────────────────────

  /**
   * Resolve the four MkDocs preprocessing layers TRaSH-Guides uses
   * (snippets, include-markdown, macros, markdownextradata) against the
   * checkout, producing readable markdown. See trash-guides-converter.ts.
   */
  private async ingestTrashGuides(
    source: DocSource,
    cloneDir: string,
    version: string | undefined,
  ): Promise<DocSet> {
    const converted = await convertTrashGuides(cloneDir);
    if (converted.length === 0) {
      throw new Error(`GitIngestor: trash-guides conversion produced 0 pages for ${source.name}`);
    }
    const files = new Map<string, DocFile>();
    for (const cf of converted) {
      files.set(cf.path, new DocFile(cf.path, cf.content));
    }
    console.log(`  [${source.name}] resolved ${files.size} markdown pages`);
    return new DocSet(source, files, new Date(), version);
  }

  // ─── SVD (CMSIS System View Description) ingestion ──────────────

  /**
   * Convert one or more checked-out `.svd` register-map files into
   * per-peripheral markdown plus a per-device `index.md`. One `.svd`
   * describes a whole device, so output paths are prefixed with the
   * device name (from the SVD `<name>`) to keep multiple devices in a
   * single source separate. See `svd-converter.ts` for why this is an
   * ingestor-side structural transform rather than a normaliser.
   */
  private async ingestSvd(
    source: DocSource,
    cloneDir: string,
    version: string | undefined,
    branch: string | undefined,
  ): Promise<DocSet> {
    const roots =
      source.paths.length > 0 ? source.paths.map((p) => path.join(cloneDir, p)) : [cloneDir];
    const svdFiles: Array<{ repoRelPath: string; content: string }> = [];
    for (const root of roots) {
      await collectSvd(root, cloneDir, svdFiles);
    }
    if (svdFiles.length === 0) {
      throw new Error(
        `GitIngestor: no .svd files under ${source.paths.join(", ") || cloneDir} for ${source.name}`,
      );
    }

    const files = new Map<string, DocFile>();
    for (const { repoRelPath, content } of svdFiles) {
      const fallbackName = path.basename(repoRelPath, ".svd");
      const origin = source.publicUrl?.(repoRelPath) ?? repoBrowseUrl(source.url, repoRelPath, branch);
      let converted;
      try {
        converted = convertSvdToMarkdown(content, fallbackName);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.warn(`  [${source.name}] failed to convert ${repoRelPath}: ${msg}`);
        continue;
      }
      for (const cf of converted) {
        files.set(cf.path, new DocFile(cf.path, cf.content, { originUrl: origin }));
      }
    }
    if (files.size === 0) {
      throw new Error(`GitIngestor: SVD conversion produced 0 pages for ${source.name}`);
    }
    console.log(`  [${source.name}] converted ${svdFiles.length} SVD file(s) → ${files.size} pages`);
    return new DocSet(source, files, new Date(), version);
  }

  // ─── Multi-spec OpenAPI ingestion ──────────────────────────────────

  /**
   * Walks a git repo directory containing multiple OpenAPI specs (e.g.
   * APIs-guru/openapi-directory). For each service dir, finds the latest
   * version's spec file, converts it to markdown, and prefixes output
   * paths with the service name.
   */
  private async ingestOpenApiDir(
    source: DocSource,
    cloneDir: string,
    version: string | undefined,
  ): Promise<DocSet> {
    const rootDir = source.rootPath
      ? path.join(cloneDir, source.rootPath)
      : cloneDir;

    if (!(await exists(rootDir))) {
      throw new Error(`GitIngestor: openapi-dir root not found: ${rootDir}`);
    }

    // Build urlPattern filter regex
    const filterRe = source.urlPattern ? new RegExp(source.urlPattern) : undefined;

    // List service directories under rootDir
    const serviceDirs = await fs.readdir(rootDir, { withFileTypes: true });
    const files = new Map<string, DocFile>();
    const errors: string[] = [];

    for (const entry of serviceDirs) {
      if (!entry.isDirectory()) continue;
      const serviceName = entry.name;

      // Apply urlPattern filter against service dir name
      if (filterRe && !filterRe.test(serviceName)) continue;

      try {
        const specPath = await findLatestSpec(path.join(rootDir, serviceName));
        if (!specPath) {
          console.warn(`  [${source.name}] no spec found for ${serviceName}, skipping`);
          continue;
        }

        const raw = await fs.readFile(specPath, "utf-8");
        const specFiles = convertOpenApiToMarkdown(raw, serviceName);

        for (const sf of specFiles) {
          // Prefix with service name: lambda/api/overview.md
          const filePath = `${serviceName}/${sf.path}`;
          files.set(filePath, new DocFile(filePath, sf.content));
        }

        console.log(`  [${source.name}] ${serviceName}: ${specFiles.length} files`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        errors.push(`${serviceName}: ${msg}`);
        console.warn(`  [${source.name}] failed to convert ${serviceName}: ${msg}`);
      }
    }

    if (files.size === 0 && errors.length > 0) {
      throw new Error(
        `GitIngestor: all openapi-dir conversions failed. First error: ${errors[0]}`,
      );
    }

    console.log(
      `  [${source.name}] converted ${files.size} files from ${files.size > 0 ? new Set([...files.keys()].map((k) => k.split("/")[0])).size : 0} services`,
    );
    return new DocSet(source, files, new Date(), version);
  }
}

/**
 * (Re-)applied every run: idempotent when `paths` match the stored config,
 * and picks up changes to them otherwise.
 */
async function checkoutPaths(source: DocSource, cloneDir: string): Promise<void> {
  if (source.paths.length === 0) return;
  await execFileAsync("git", ["sparse-checkout", "init", "--cone"], {
    cwd: cloneDir,
    timeout: GIT_FAST_TIMEOUT,
  });
  // --skip-checks: a `paths` entry may be a single file (SVD sources).
  // Cone mode then treats it as a directory, which still materialises
  // the file (cone mode checks out every file directly inside each
  // ancestor dir); collectSvd reads only the listed path. Without the
  // flag git refuses a file path once the index holds it ("is not a directory"),
  // i.e. on every run after the first (`clone --no-checkout` leaves
  // the index empty, so the first run passes): build.yml 255/258.
  await execFileAsync("git", ["sparse-checkout", "set", "--skip-checks", ...source.paths], {
    cwd: cloneDir,
    timeout: GIT_FAST_TIMEOUT,
  });
  // git checkout fetches blob content for the sparse paths over the
  // network - use the longer clone timeout, not the fast one.
  await execFileAsync("git", ["checkout"], {
    cwd: cloneDir,
    timeout: GIT_CLONE_TIMEOUT,
  });
}

/** The URL as it was cloned (not rewritten by `url.insteadOf`). */
async function originUrlOf(cloneDir: string): Promise<string | undefined> {
  try {
    const out = await execFileAsync("git", ["config", "--get", "remote.origin.url"], {
      cwd: cloneDir,
      timeout: GIT_FAST_TIMEOUT,
    });
    return out.stdout.trim();
  } catch {
    return undefined;
  }
}

/**
 * True only when the remote answers and lacks the checked-out branch
 * (`ls-remote --exit-code` exits 2). An unreachable remote exits 128.
 */
async function upstreamBranchGone(cloneDir: string): Promise<boolean> {
  try {
    const head = await execFileAsync("git", ["rev-parse", "--abbrev-ref", "HEAD"], {
      cwd: cloneDir,
      timeout: GIT_FAST_TIMEOUT,
    });
    await execFileAsync("git", ["ls-remote", "--exit-code", "origin", `refs/heads/${head.stdout.trim()}`], {
      cwd: cloneDir,
      timeout: GIT_CLONE_TIMEOUT,
    });
    return false;
  } catch (err) {
    return (err as { code?: unknown }).code === 2;
  }
}

/**
 * Find the latest versioned spec file under a service directory.
 * Structure: {serviceDir}/{version}/openapi.yaml (or .json, swagger.*)
 * Sorts version dirs lexicographically and picks the last (latest).
 */
async function findLatestSpec(serviceDir: string): Promise<string | undefined> {
  const entries = await fs.readdir(serviceDir, { withFileTypes: true });
  const versionDirs = entries
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort(); // lexicographic sort — works for ISO dates and semver

  // Walk versions from latest to oldest, return first spec found
  for (let i = versionDirs.length - 1; i >= 0; i--) {
    const versionDir = path.join(serviceDir, versionDirs[i]);
    const versionEntries = await fs.readdir(versionDir);
    const specFile = versionEntries.find((f) => OPENAPI_FILENAMES.has(f));
    if (specFile) {
      return path.join(versionDir, specFile);
    }
  }

  // Also check for spec files directly in service dir (no version subdirs)
  const directEntries = await fs.readdir(serviceDir);
  const directSpec = directEntries.find((f) => OPENAPI_FILENAMES.has(f));
  if (directSpec) {
    return path.join(serviceDir, directSpec);
  }

  return undefined;
}

async function exists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

/**
 * Collect `.svd` files under `root` (which may itself be a single `.svd`
 * file, so sparse-checkout of a lone file path works too). Records the
 * repo-relative path (for origin URLs) and the raw XML content.
 */
async function collectSvd(
  root: string,
  cloneDir: string,
  out: Array<{ repoRelPath: string; content: string }>,
): Promise<void> {
  let st;
  try {
    st = await fs.stat(root);
  } catch {
    return; // path not materialised by sparse checkout
  }
  if (st.isFile()) {
    if (root.endsWith(".svd")) {
      out.push({
        repoRelPath: path.relative(cloneDir, root),
        content: await fs.readFile(root, "utf-8"),
      });
    }
    return;
  }
  if (!st.isDirectory()) return;
  for (const entry of await fs.readdir(root, { withFileTypes: true })) {
    const full = path.join(root, entry.name);
    if (entry.isDirectory()) {
      await collectSvd(full, cloneDir, out);
    } else if (entry.isFile() && entry.name.endsWith(".svd")) {
      out.push({
        repoRelPath: path.relative(cloneDir, full),
        content: await fs.readFile(full, "utf-8"),
      });
    }
  }
}
