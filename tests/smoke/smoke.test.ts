/**
 * Smoke tests against a live docs-ssh container.
 *
 * Requires: a running container on localhost:2222 (or DOCS_SSH_PORT).
 * Run: pnpm test:smoke
 *
 * These tests verify every source has files, the index is searchable,
 * API specs have resolved schemas, builtins work, and fixes are deployed.
 */

import { describe, it, expect, beforeAll } from "vitest";
import { execSync } from "node:child_process";
import { SOURCES } from "../../src/application/sources.js";
import { MAX_BAD_SOURCES } from "../../src/ci/docs-gate.js";
import { API_OVERVIEW_SOURCES, SOURCE_FLOORS, TOLERATED_MISSING } from "../../src/ci/source-floors.js";
import { HEALTH_FILE, type HealthReport } from "../../src/ci/source-health.js";

const HOST = process.env.DOCS_SSH_HOST ?? "localhost";
const PORT = process.env.DOCS_SSH_PORT ?? "2222";
const SSH_OPTS = `-o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null -o LogLevel=ERROR -o ConnectTimeout=5 -p ${PORT}`;

/**
 * Run an SSH command. Uses single-quoted wrapping to prevent local shell expansion.
 *
 * Retries on transient connection failures (Connection refused / reset / timed out)
 * up to 3 times with 2s backoff. The host-mode Caddy proxy that fronts :2222 can be
 * recreated by a cascade Composer job mid-test (e.g. after a docs-ssh deploy triggers
 * a sync_redeploy on caddy), opening a ~10s window where the listener is gone. The
 * release workflow waits for cascade jobs to settle before smoke, but this is cheap
 * insurance against any future unrelated blip (cert renewal, sshd reload, etc).
 */
function ssh(cmd: string): string {
  const fullCmd = `ssh ${SSH_OPTS} docs@${HOST} '${cmd.replace(/'/g, "'\\''")}'`;
  const maxAttempts = 3;
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return execSync(fullCmd, {
        timeout: 15_000,
        encoding: "utf-8",
      }).trim();
    } catch (err) {
      lastErr = err;
      const e = err as { stderr?: Buffer | string; stdout?: Buffer | string };
      const out = `${e.stderr?.toString() ?? ""}${e.stdout?.toString() ?? ""}`;
      const transient = /Connection refused|Connection reset|Connection timed out|kex_exchange_identification/.test(out);
      if (!transient || attempt === maxAttempts) throw err;
      // Synchronous 2s backoff before retry (no async sleep available in execSync flow).
      execSync("sleep 2");
    }
  }
  throw lastErr;
}

/** Parse "name: count" lines into structured data. */
function parseSources(raw: string): Array<{ name: string; count: number }> {
  return raw
    .split("\n")
    .filter((l) => l.includes(":"))
    .map((l) => {
      const [name, rest] = l.split(":");
      const count = parseInt(rest.trim());
      return { name: name.trim(), count };
    })
    .filter((s) => !isNaN(s.count));
}

// ─── Discover sources from the live container ───────────────────────

let allSources: Array<{ name: string; count: number }> = [];
let docSources: Array<{ name: string; count: number }> = [];
let apiSources: Array<{ name: string; count: number }> = [];
/** null on an image built without the docs gate: nothing is excused then. */
let health: HealthReport | null = null;

/** The live copy says this source is bad; the gate published it anyway. */
const isBad = (name: string) => (health?.sources[name]?.state ?? "ok") !== "ok";

beforeAll(() => {
  // Verify connectivity
  expect(ssh("echo ok")).toBe("ok");

  const raw = ssh(
    'for d in /docs/*/; do name=$(basename "$d"); count=$(find "$d" -type f | wc -l); echo "$name: $count"; done',
  );
  allSources = parseSources(raw);
  docSources = allSources.filter((s) => !s.name.endsWith("-api"));
  apiSources = allSources.filter((s) => s.name.endsWith("-api"));

  const report = ssh(`cat /docs/${HEALTH_FILE} 2>/dev/null || true`);
  health = report ? (JSON.parse(report) as HealthReport) : null;
}, 30_000);

// ─── Every source has files ─────────────────────────────────────────

describe("source file counts", () => {
  it("has at least 120 sources", () => {
    expect(allSources.length).toBeGreaterThanOrEqual(120);
  });

  it("no source has 0 files", () => {
    const empty = allSources.filter((s) => s.count === 0);
    expect(empty, `Empty sources: ${empty.map((s) => s.name).join(", ")}`).toHaveLength(0);
  });

  it(`at most ${MAX_BAD_SOURCES} sources are bad`, () => {
    const bad = Object.entries(health?.sources ?? {})
      .filter(([name, s]) => isBad(name) && !s.tolerated)
      .map(([name]) => name);
    expect(bad.length, `Bad sources: ${bad.join(", ")}`).toBeLessThanOrEqual(MAX_BAD_SOURCES);
  });

  // A defined source with no directory at all (fetch failed on a cold
  // cache) is invisible to the 0-files check above: run 28 shipped without
  // flyio-api, akamai, ietf-rfc and three more while smoke stayed silent on them.
  it("every source in sources.ts is present", () => {
    const present = new Set(allSources.map((s) => s.name));
    const missing = SOURCES.map((s) => s.name).filter((n) => !present.has(n) && !TOLERATED_MISSING[n] && !isBad(n));
    expect(missing, `Missing sources: ${missing.join(", ")}`).toHaveLength(0);
  });

  // Floors shared with the pre-build gate (src/ci/source-floors.ts).
  const expectedMinimums = SOURCE_FLOORS;

  for (const [name, min] of Object.entries(expectedMinimums)) {
    it(`${name} has >= ${min} files`, (ctx) => {
      ctx.skip(isBad(name));
      const source = allSources.find((s) => s.name === name);
      expect(source, `source "${name}" not found in: ${allSources.map((s) => s.name).join(", ")}`).toBeDefined();
      expect(source!.count).toBeGreaterThanOrEqual(min);
    });
  }
});

// ─── Search index ───────────────────────────────────────────────────

describe("search index", () => {
  it("index exists and has entries", () => {
    const count = ssh("wc -l < /docs/_index.tsv");
    expect(parseInt(count)).toBeGreaterThan(10000);
  });

  it("index has entries for every source with markdown content", () => {
    // build-index.sh only indexes *.md files. Sources that retain raw
    // HTML (e.g. JS-rendered upstreams where Turndown produces ~nothing
    // and HtmlNormaliser's safety net keeps the HTML) won't appear in
    // the index — that's by design, not a bug. Filter out HTML-only
    // sources before asserting.
    //
    // One pass over the files and one over the index: a find and an rg per
    // source took 19-21 s on a busy host, over ssh()'s 15 s limit (docs-ssh#74).
    const raw = ssh(
      'cd /docs && find . -mindepth 2 -name "*.md" | cut -d/ -f2 | sort -u | sed "s/^/md /"; '
        + 'cut -d/ -f1 /docs/_index.tsv | sort -u | sed "s/^/idx /"',
    );
    const named = (kind: string) =>
      raw.split("\n").filter((l) => l.startsWith(`${kind} `)).map((l) => l.slice(kind.length + 1));
    const withPages = named("md");
    const indexed = new Set(named("idx"));
    // An empty listing must not pass as "nothing missing".
    expect(withPages.length).toBeGreaterThan(100);
    const missing = withPages.filter((name) => !indexed.has(name));
    expect(missing, `Sources with .md files but no index entries: ${missing.join(", ")}`).toHaveLength(0);
  });

  it("enriched index: headings in summary field", () => {
    // Look for an actual RLS landing page entry, not just any page
    // that mentions row-level-security in passing. A real RLS doc has
    // the phrase in its title or first prose line, so we anchor on a
    // path containing 'row-level-security' as a basename.
    const entry = ssh("rg '/row-level-security\\.md\\t' /docs/_index.tsv | head -1");
    expect(entry).toMatch(/Row[ -]Level Security/);
    expect(entry.length).toBeGreaterThan(100);
  });

  it("search: row security finds postgres docs", () => {
    const results = ssh("rg -i 'row security' /docs/_index.tsv | rg '^postgres/'");
    expect(results).toContain("postgres/");
  });

  it("search: auth finds supabase docs", () => {
    const results = ssh("rg -i 'auth' /docs/_index.tsv | rg '^supabase/' | head -5");
    expect(results).toContain("supabase/");
  });

  it("search: workers finds cloudflare docs", () => {
    const results = ssh("rg -i 'workers' /docs/_index.tsv | rg '^cloudflare/' | head -5");
    expect(results).toContain("cloudflare/");
  });

  // ─── Frontmatter extraction ─────────────────────────────────────

  it("frontmatter: traefik descriptions in index", () => {
    const out = ssh("rg '^traefik/' /docs/_index.tsv | rg -i 'migrate' | head -3");
    expect(out).toContain("migrate");
    // Should have description text, not just headings
    expect(out.length).toBeGreaterThan(80);
  });

  it("frontmatter: kubernetes descriptions in index", () => {
    // kubernetes home _index.md has a multi-line description
    const out = ssh("rg '^kubernetes/home/_index.md' /docs/_index.tsv");
    expect(out).toContain("Kubernetes");
    expect(out).toContain("container");
  });

  it("frontmatter: mdn titles from frontmatter", () => {
    const out = ssh("rg '^mdn/web/css/index.md' /docs/_index.tsv");
    expect(out).toContain("CSS");
    // Should not leak frontmatter fields into summary
    expect(out).not.toContain("slug:");
    expect(out).not.toContain("page-type:");
  });

  it("frontmatter: no YAML field leakage in summary", () => {
    // Count index entries where summary column starts with "title:" (field leakage)
    const out = ssh("awk -F'\\t' '$3 ~ /^title:/' /docs/_index.tsv | wc -l");
    const count = parseInt(out.trim());
    // Allow very few (edge cases) but not widespread leakage
    expect(count, "title: field leaking into summary column").toBeLessThan(10);
  });
});

// ─── API specs ($ref resolution) ────────────────────────────────────

describe("API specs", () => {
  it("has at least 6 API sources", () => {
    expect(apiSources.length).toBeGreaterThanOrEqual(6);
  });

  for (const api of API_OVERVIEW_SOURCES) {
    it(`${api} has overview.md`, (ctx) => {
      ctx.skip(isBad(api));
      const out = ssh(`test -f /docs/${api}/api/overview.md && echo yes || echo no`);
      expect(out).toBe("yes");
    });
  }

  it("cloudflare-api overview has endpoint groups", () => {
    const out = ssh("rg 'endpoints' /docs/cloudflare-api/api/overview.md | head -3");
    expect(out).toContain("endpoints");
  });

  it("API schemas contain resolved types (not all any)", () => {
    // rg regex OR: string|integer|boolean
    const cfTypes = ssh(
      "rg -c 'string|integer|boolean' /docs/cloudflare-api/api/zone.md 2>/dev/null || echo 0",
    );
    const k8sTypes = ssh(
      "rg -c 'string|integer|boolean' /docs/kubernetes-api/api/overview.md 2>/dev/null || echo 0",
    );
    const total = parseInt(cfTypes) + parseInt(k8sTypes);
    expect(total, "No resolved types in API specs").toBeGreaterThan(0);
  });
});

// ─── Content tools ──────────────────────────────────────────────────

describe("content tools", () => {
  it("cat reads files", () => {
    const out = ssh("cat /docs/supabase/guides/auth.md | head -3");
    expect(out).toContain("Auth");
  });

  it("bat with --decorations=always shows line numbers over SSH pipe", () => {
    const out = ssh(
      "bat --decorations=always --paging=never --color=never --style=numbers /docs/supabase/guides/auth.md | head -3",
    );
    expect(out).toMatch(/^\s*\d+/); // line number prefix
  });

  it("bat --line-range reads specific lines", () => {
    const out = ssh(
      "bat --plain --paging=never --color=never --line-range=1:3 /docs/supabase/guides/auth.md",
    );
    const lines = out.split("\n").filter((l) => l.trim());
    expect(lines.length).toBeLessThanOrEqual(3);
  });

  it("rg --json returns structured output", () => {
    const out = ssh('rg --json "Auth" /docs/supabase/guides/auth.md | head -5');
    expect(out).toContain('"type"');
  });

  it("rg -n shows line numbers", () => {
    const out = ssh('rg -n "^#" /docs/supabase/guides/auth.md | head -3');
    expect(out).toMatch(/^\d+:/);
  });

  it("tree shows directory structure", () => {
    const out = ssh("tree /docs/supabase/ -L 1");
    expect(out).toContain("directories");
  });

  it("find locates files by pattern", () => {
    const out = ssh("find /docs/supabase -name '*auth*' -type f | head -5");
    expect(out).toContain("auth");
  });
});

// ─── Built-in commands ──────────────────────────────────────────────

describe("builtins", () => {
  it("help returns usage info", () => {
    const out = ssh("help");
    expect(out).toContain("docs");
  });

  it("sources lists all doc sets", () => {
    const out = ssh("sources");
    expect(out).toContain("supabase");
    expect(out).toContain("cloudflare");
    expect(out).toContain("postgres");
  });

  it("agents (default) outputs SSH instructions", () => {
    const out = ssh("agents");
    expect(out).toContain("Documentation");
    expect(out).toContain("rg");
  });

  it("agents pi references docs_* extension tools", () => {
    const out = ssh("agents pi");
    expect(out).toContain("docs_search");
    expect(out).toContain("docs_read");
    expect(out).toContain("docs_grep");
    expect(out).toContain("docs_find");
    expect(out).toContain("docs_summary");
    expect(out).toContain("docs_sources");
    expect(out).not.toContain("ssh -p");
  });

  it("agents pi includes related source groups", () => {
    const out = ssh("agents pi");
    expect(out).toContain("Related source groups");
    expect(out).toContain("Auth & identity");
    expect(out).toContain("Databases");
  });

  it("agents opencode references custom tools", () => {
    const out = ssh("agents opencode");
    expect(out).toContain("docs_search");
    expect(out).toContain("docs_read");
    expect(out).toContain("Always use custom");
  });

  it("agents opencode includes related source groups", () => {
    const out = ssh("agents opencode");
    expect(out).toContain("Related source groups");
    expect(out).toContain("Auth & identity");
    expect(out).toContain("Databases");
    expect(out).toContain("Infrastructure");
  });

  it("agents (default) includes related source groups", () => {
    const out = ssh("agents");
    expect(out).toContain("Related source groups");
    expect(out).toContain("Reverse proxy");
    expect(out).toContain("Frontend frameworks");
  });

  it("agents claude outputs CLAUDE.md format", () => {
    const out = ssh("agents claude");
    expect(out).toContain("# CLAUDE.md");
  });

  it("agents cursor outputs instructions", () => {
    const out = ssh("agents cursor");
    expect(out).toContain("Documentation");
  });

  it("agents skill outputs YAML frontmatter", () => {
    const out = ssh("agents skill");
    expect(out).toContain("---");
    expect(out).toContain("name: docs-ssh");
  });

  it("tools outputs valid TypeScript", () => {
    const out = ssh("tools");
    expect(out).toContain('import { z } from "zod"');
    expect(out).toContain("export const search");
    expect(out).toContain("export const read");
    expect(out).toContain("export const grep");
    expect(out).toContain("export const summary");
    expect(out).toContain("export const sources");
  });

  it("tools pi outputs valid TypeScript Pi extension (TypeBox)", () => {
    const out = ssh("tools pi");
    expect(out).toContain("@earendil-works/pi-coding-agent");
    expect(out).toContain("defineTool");
    expect(out).toContain("docs_search");
    expect(out).toContain("docs_read");
    expect(out).toContain("SSH_HOST");
    expect(out).toContain("SSH_PORT");
  });
});

// ─── Caching ────────────────────────────────────────────────────────

describe("command caching", () => {
  it("repeated command succeeds (cache hit)", () => {
    const query = "rg -i 'smoke-test-cache-probe' /docs/_index.tsv || true";
    ssh(query);
    ssh(query); // cache hit
    expect(true).toBe(true);
  });
});

// ─── Security ───────────────────────────────────────────────────────

describe("security", () => {
  it("no .stamp.json files in image", () => {
    const count = ssh("find /docs -name '.stamp.json' | wc -l");
    expect(parseInt(count)).toBe(0);
  });

  it("no ANSI escape sequences in doc content (sample check)", () => {
    const ansiCount = ssh(
      "rg -c '\\x1b\\[' /docs/supabase/guides/auth.md 2>/dev/null || echo 0",
    );
    expect(parseInt(ansiCount)).toBe(0);
  });
});

// ─── Content negotiation (markdown via Accept: text/markdown) ─────
//
// Verifies HTML-scraping sources whose upstreams honour
// `Accept: text/markdown` (see acceptmarkdown.com spec / Cloudflare
// Markdown for Agents) ended up on disk as clean .md files with no
// HTML tag leakage. Designed to pass on both pre- and post-feature
// container builds:
//   - On post-feature builds: assertions verify negotiated markdown
//     reached disk intact (frontmatter, no <script>, no raw HTML).
//   - On pre-feature builds: same sources existed as Turndown output,
//     which also has no <script> tags and uses markdown link syntax.
//     Frontmatter-specific tests skip when no frontmatter is detected.

describe("negotiated-markdown content shape", () => {
  /**
   * Files under /docs/<name> with a line matching `pattern` (an awk ERE)
   * outside code fences and inline code, capped at 5. Scans every .md file
   * so the result does not depend on find order: a one-file sample flapped
   * with the directory order of each refetch (build run 140).
   */
  function unfencedHits(name: string, pattern: string): string[] {
    const prog =
      "FNR==1{f=0} /^[ \\t]*(```|~~~)/{f=!f; next} f{next} " +
      "{gsub(/`[^`]*`/,\"\")} " +
      `/${pattern}/{print FILENAME; nextfile}`;
    const out = ssh(`find /docs/${name} -name '*.md' -exec awk '${prog}' {} + | head -5`);
    return out ? out.split("\n") : [];
  }

  function sourceExists(name: string): boolean {
    return docSources.some((s) => s.name === name && s.count > 0);
  }

  it("HTML-scraping markdown-capable sources have zero .html files on disk", () => {
    // Whether the markdown came via content negotiation (new) or
    // Turndown rename (existing), the final extension must always be
    // `.md`. Catches the path-rewrite regression where pre-normalised
    // files were stuck as .html.
    const candidates = [
      "cloudflare-blog",
      "cloudflare-changelog",
      "ansible",
      "patroni",
      "prisma",
      "resend",
      "turborepo",
      "vercel-blog",
    ];
    for (const name of candidates) {
      if (!sourceExists(name)) continue;
      const htmlCount = parseInt(
        ssh(`find /docs/${name} -name '*.html' 2>/dev/null | wc -l || echo 0`),
      );
      expect(htmlCount, `${name} must contain no .html files`).toBe(0);
    }
  });

  it("no <script>/<style>/<nav>/<footer> tags leaked into markdown bodies", () => {
    // Structural sanity check that works on both Turndown output and
    // content-negotiated markdown. HtmlNormaliser strips these tags
    // before Turndown runs; Cloudflare's Markdown for Agents strips
    // them in its pre-processor. An escaped `\<script>` in prose is text.
    const candidates = ["cloudflare-blog", "cloudflare-changelog", "ansible", "prisma"];
    for (const name of candidates) {
      if (!sourceExists(name)) continue;
      const hits = unfencedHits(name, "(^|[^\\\\])<(script|style|nav|footer)[ \\t>]");
      expect(hits, `${name}: raw <script>/<style>/<nav>/<footer> outside code`).toEqual([]);
    }
  });

  it("markdown bodies use markdown link syntax, not HTML <a> tags", () => {
    // [text](url), not <a href="...">text</a>. Turndown produces the
    // markdown form; MarkdownCleaner rewrites what upstream converters
    // leave as raw HTML (ansible <dl> blocks, cloudflare-blog tag lists).
    const candidates = ["ansible", "prisma", "cloudflare-changelog", "cloudflare-blog"];
    for (const name of candidates) {
      if (!sourceExists(name)) continue;
      const hits = unfencedHits(name, "<a[ \\t]+href=");
      expect(hits, `${name}: raw <a href> outside code`).toEqual([]);
    }
  });

  it("cloudflare-changelog: emits frontmatter when content-negotiation is active", () => {
    // Cloudflare's Markdown for Agents synthesises YAML frontmatter
    // (title/description/image) from <meta> tags. Old Turndown output
    // does NOT have frontmatter. Test passes either way: explicit
    // skip when frontmatter is absent (= pre-feature deployment).
    if (!sourceExists("cloudflare-changelog")) return;
    // Every file: count those opening with a frontmatter block, and list
    // blocks that close without a title: line.
    const prog =
      "FNR==1{t=0; fm=($0 ~ /^---[ \\t]*$/); if (fm) m++} " +
      "fm && /^title:/{t=1} " +
      "fm && FNR>1 && /^---/{fm=0; if (!t) print FILENAME} " +
      "END{print \"withFrontmatter=\" m+0}";
    const out = ssh(`find /docs/cloudflare-changelog -name '*.md' -exec awk '${prog}' {} +`);
    // find -exec + may run awk more than once: sum every count line.
    const all = out.split("\n");
    const withFm = all
      .filter((l) => l.startsWith("withFrontmatter="))
      .reduce((n, l) => n + Number(l.split("=")[1]), 0);
    const lines = all.filter((l) => l && !l.startsWith("withFrontmatter="));
    // Pre-feature deployment: Turndown output, no frontmatter anywhere.
    if (withFm === 0) return;
    expect(lines.slice(0, 5), "frontmatter blocks without title:").toEqual([]);
  });
});
