import { DocSource } from "../domain/DocSource.js";
import { klcPublicUrl, lexicanumPublicUrl, win32ApiPublicUrl, win32DocsPublicUrl, windowsDriversPublicUrl, windowsDdiPublicUrl } from "./public-urls.js";
import { vendorPdfFields } from "./vendor-docs.js";

// Browser User-Agent for the few government legislation sites that
// block non-browser UAs at the WAF/TLS layer (verified: planalto.gov.br
// ECONNRESETs, legisquebec.gouv.qc.ca and sso.agc.gov.sg 403 the
// docs-ssh UA, all 200 with a browser UA). Passed via DocSource.userAgent.
const BROWSER_UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

/**
 * Canonical definitions of all doc sources.
 *
 * Each source uses the best available fetch method:
 * - Supabase: git sparse-checkout of apps/docs/content (789 MDX files, full coverage)
 * - Cloudflare: llms-full.txt (40MB full dump) + git repo for raw MDX
 * - Vercel: llms-full.txt (11MB full dump)
 * - Next.js: llms-full.txt (full dump)
 * - Astro: llms-full.txt (full dump)
 * - MCP: llms.txt → per-page markdown URLs
 * - Fly.io: sitemap → HTML pages (filtered to /docs/)
 * - Tailwind: git repo with MDX docs
 * - Rust: git repo (The Rust Book)
 * - Postgres: TOC discovery → HTML pages
 * - AWS: llms-index → per-service llms.txt → HTML pages
 *
 * No hardcoded URL lists. The daily CI cron picks up changes automatically.
 */
export const SOURCES: readonly DocSource[] = [
  // ─── Supabase ──────────────────────────────────────────────────────

  // Git sparse-checkout of apps/docs/content — covers all guides, troubleshooting,
  // and reference pages including realtime/broadcast, postgres-changes, authorization,
  // etc. that the official tarball omits (~789 MDX files vs ~553 in the tarball).
  new DocSource({
    name: "supabase",
    type: "git",
    url: "https://github.com/supabase/supabase",
    format: "mdx",
    paths: ["apps/docs/content"],
    rootPath: "apps/docs/content",
    // Inline `<$Partial path="..." />` transclusions from `_partials/` and
    // drop the fragments from the served set (otherwise referencing pages
    // lose content and the raw directive leaks as noise).
    resolvePartials: true,
  }),

  // Blog — MDX source from the supabase/supabase repo
  new DocSource({
    name: "supabase-blog",
    type: "git",
    url: "https://github.com/supabase/supabase",
    format: "mdx",
    paths: ["apps/www/_blog"],
    rootPath: "apps/www/_blog",
  }),

  // @supabase/server — server-side auth/client utilities for Edge Functions, Workers, Hono.
  // No `paths` — DocSource.paths are scanned via readdir (dirs only); listing files there
  // crashes with ENOTDIR. The extension filter (.md/.mdx) already narrows the walk.
  new DocSource({
    name: "supabase-server",
    type: "git",
    url: "https://github.com/supabase/server",
    format: "markdown",
  }),

  // Foreign Data Wrappers catalog (mkdocs). The `supabase` docs tarball ships
  // only wrappers/overview.md; the per-wrapper catalog pages (s3, bigquery,
  // iceberg, snowflake, clickhouse, …) live in this repo under docs/.
  new DocSource({
    name: "supabase-wrappers",
    type: "git",
    url: "https://github.com/supabase/wrappers",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // Supabase ETL - the engine behind managed external replication (Fumadocs
  // site; docs moved from docs/src/content/docs to site/content/docs in the
  // upstream repo). The main docs cover only the Dashboard UX; architecture,
  // events, schema-changes and destination guides live here.
  new DocSource({
    name: "supabase-etl",
    type: "git",
    url: "https://github.com/supabase/etl",
    format: "mdx",
    paths: ["site/content/docs"],
    rootPath: "site/content/docs",
  }),

  // Supabase CLI reference. Upstream removed the committed per-command
  // markdown (apps/cli-go/docs) when porting the CLI from Go to TypeScript -
  // the reference is now generated at build time and published as a single
  // server-rendered page with #supabase-<command> anchors. Per-command URLs
  // all return the same shell, so we mirror the one usage page.
  new DocSource({
    name: "supabase-cli",
    type: "http",
    url: "https://supabase.com/docs/reference/cli/usage",
    format: "html",
  }),

  // Changelog - the full history (2022 to present, ~200 entries) lives on
  // supabase.com/changelog, which is backed by GitHub org-level
  // discussions (github.com/orgs/supabase/discussions) in the Changelog
  // category. There's no RSS feed (supabase.com/changelog/rss.xml 404s)
  // and no per-changelog sitemap, but the index page's SSR HTML embeds
  // every `href="/changelog/<id>-<slug>"` link, so `toc` discovery
  // harvests all entry URLs. Each entry page honours
  // `Accept: text/markdown` content negotiation and returns clean
  // markdown with YAML frontmatter (number/slug/published/discussion/
  // labels), bypassing Turndown via preNormalised. `urlPattern` filters
  // the harvested hrefs down to numeric-id entry pages (drops nav/self
  // links). urlToPath yields `<id>-<slug>.md`.
  new DocSource({
    name: "supabase-changelog",
    type: "http",
    url: "https://supabase.com/changelog/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://supabase.com/changelog",
    urlPattern: "supabase\\.com/changelog/[0-9]+-",
  }),

  // Incident + status history - status.supabase.com moved from Atlassian
  // Statuspage to incident.io in 2026-10 (Next.js on Vercel). The old
  // /history.json + /incidents/<code>.json endpoints are gone. The new
  // proxy API serves a rolling ~3-month window only: `/proxy/<host>/incidents`
  // lists every current incident (no paging; query params are ignored) and
  // `/proxy/<host>/incidents/<id>` returns the full update timeline. `discovery:
  // "incidentio"` drives the list-then-fetch-each flow (incidentio-converter.ts),
  // emitting one `incidents/<id>.md` per incident. Because the window rolls,
  // the ingestor carries forward every older incident file from the previous
  // output dir so the Atlassian-era archive is preserved across fetches.
  new DocSource({
    name: "supabase-status",
    type: "http",
    url: "https://status.supabase.com",
    format: "markdown",
    discovery: "incidentio",
  }),

  // ─── Logflare ─────────────────────────────────────────────────────

  // Git sparse — Supabase's logging platform. Docs live inside the
  // main logflare repo as a Docusaurus site.
  new DocSource({
    name: "logflare",
    type: "git",
    url: "https://github.com/Logflare/logflare",
    format: "markdown",
    paths: ["docs/docs.logflare.com/docs"],
    rootPath: "docs/docs.logflare.com/docs",
  }),

  // ─── Cloudflare ────────────────────────────────────────────────────

  // llms-full.txt — entire docs in one 40MB file, pre-split into pages
  new DocSource({
    name: "cloudflare",
    type: "http",
    url: "https://developers.cloudflare.com/",
    format: "markdown",
    discovery: "llms-full",
    discoveryUrl: "https://developers.cloudflare.com/llms-full.txt",
  }),

  // Blog — HTML pages from sitemap (~3500 posts). blog.cloudflare.com is
  // itself behind Cloudflare's bot / rate management, so the default
  // 15-wide burst trips throttling and collapses the source to zero
  // files (it then blows the 10-min source deadline). Throttle to 4-wide
  // and grant a 40-min deadline so the gentler scrape completes. Verified
  // live: 4-wide fetches all 3523 pages with zero retries/429s in ~25min
  // (40-min deadline leaves margin). The host also honours
  // `Accept: text/markdown` content negotiation, so every page comes back
  // as compact markdown (~4k tokens/page) that bypasses Turndown.
  new DocSource({
    name: "cloudflare-blog",
    type: "http",
    url: "https://blog.cloudflare.com/",
    format: "html",
    // Since 2026-10 posts are split across sitemap-posts{,-2,...}.xml (2000
    // <loc> each), so read the index; sitemap-posts.xml alone held 1952 of
    // ~3670 English posts. The index also lists archives/authors/tags.
    discovery: "sitemap-index",
    discoveryUrl: "https://blog.cloudflare.com/sitemap.xml",
    // Posts are single-segment, no trailing slash. This drops the
    // translated copies (/de-de/<slug>, which would double the request
    // count into the rate limiter for duplicate content) and the
    // /tag/, /author/ and archive index pages (trailing slash).
    urlPattern: "^https://blog\\.cloudflare\\.com/[^/]+$",
    pageConcurrency: 4,
    deadlineMs: 2_400_000,
  }),

  // Changelog — individual post pages discovered via RSS feed
  new DocSource({
    name: "cloudflare-changelog",
    type: "http",
    url: "https://developers.cloudflare.com/changelog/",
    format: "html",
    discovery: "rss",
    discoveryUrl: "https://developers.cloudflare.com/changelog/rss/index.xml",
    urlPattern: "developers\\.cloudflare\\.com/changelog/post/",
    // ~1.2k pages: default 15-wide burst trips Cloudflare rate limiting.
    // Throttle to 4 concurrent + 15-min deadline (same pattern as cloudflare-blog).
    pageConcurrency: 4,
    deadlineMs: 1_200_000,
  }),

  // ─── BunnyCDN ──────────────────────────────────────────────────────

  // llms-full.txt - entire docs.bunny.net in one ~1.3MB dump, pre-split
  // into per-page files. The BunnyWay/docs GitHub repo is only a Mintlify
  // starter template (15 scaffold files), not the real content, so the
  // single full-text dump is the cleanest mirror path.
  new DocSource({
    name: "bunnycdn",
    type: "http",
    // Public pages live under bunny.net/docs/ (the Source: lines in the dump).
    url: "https://bunny.net/docs/",
    format: "markdown",
    discovery: "llms-full",
    discoveryUrl: "https://bunny.net/docs/llms-full.txt",
  }),

  // ─── Fastly ────────────────────────────────────────────────────────

  // llms.txt - curated index of ~67 documentation page URLs under
  // www.fastly.com/documentation/. Pages are HTML; HttpIngestor's
  // content-negotiation (Accept: text/markdown) is attempted, falling
  // back to Turndown. urlPattern keeps only /documentation/ pages and
  // drops the bare landing + any external links the index references.
  new DocSource({
    name: "fastly",
    type: "http",
    url: "https://www.fastly.com/documentation/",
    format: "html",
    discovery: "llms-txt",
    discoveryUrl: "https://www.fastly.com/documentation/llms.txt",
    urlPattern: "fastly\\.com/documentation/.+",
  }),

  // ─── Vercel ────────────────────────────────────────────────────────

  // llms-full.txt — entire docs in one 11MB file
  new DocSource({
    name: "vercel",
    type: "http",
    url: "https://vercel.com/docs/",
    format: "markdown",
    discovery: "llms-full",
    discoveryUrl: "https://vercel.com/docs/llms-full.txt",
  }),

  // Blog - HTML pages from the Atom feed (Vercel dropped .md suffix support for
  // blog). vercel.com/sitemap.xml 301s to /crawled-sitemap.xml, which has
  // answered HTTP 500 since at least 2026-12-11; the feed carries only the
  // newest ~100 entries (blog and changelog together), so switch back to
  // discovery: "sitemap" with discoveryUrl .../sitemap.xml once it recovers.
  new DocSource({
    name: "vercel-blog",
    type: "http",
    url: "https://vercel.com/blog/",
    format: "html",
    discovery: "rss",
    discoveryUrl: "https://vercel.com/atom",
    urlPattern: "vercel\\.com/blog/.+",
  }),

  // Changelog - HTML pages from the same Atom feed (see vercel-blog above).
  new DocSource({
    name: "vercel-changelog",
    type: "http",
    url: "https://vercel.com/changelog/",
    format: "html",
    discovery: "rss",
    discoveryUrl: "https://vercel.com/atom",
    urlPattern: "vercel\\.com/changelog/.+",
  }),

  // ─── PostgreSQL ────────────────────────────────────────────────────

  // TOC-based discovery — all pages from the book index
  new DocSource({
    name: "postgres",
    type: "http",
    url: "https://www.postgresql.org/docs/current/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://www.postgresql.org/docs/current/bookindex.html",
    urlPattern: "postgresql\\.org/docs/current/",
    urlExclude: "(bookindex|biblio|errcodes|features|acronyms)\\.html",
  }),

  // ─── PostgREST ─────────────────────────────────────────────────

  // The REST API layer behind Supabase's auto-generated API. Docs are
  // Sphinx/RST (no markdown source, no per-page sitemap) → scrape the stable
  // TOC as HTML.
  new DocSource({
    name: "postgrest",
    type: "http",
    url: "https://docs.postgrest.org/en/stable/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://docs.postgrest.org/en/stable/",
    urlPattern: "docs\\.postgrest\\.org/en/stable/",
    urlExclude: "(genindex|search|_sources)\\.html",
    // docs.postgrest.org returns 429 to the docs-ssh User-Agent from
    // GitHub Actions IPs; a browser UA passes (verified 2026-09-09).
    userAgent: BROWSER_UA,
  }),

  // ─── pgloader ──────────────────────────────────────────────────

  // Bulk MySQL/MSSQL→Postgres migration tool referenced across the Supabase
  // migration guides. ReadTheDocs/Sphinx (RST) → scrape the latest TOC as HTML.
  new DocSource({
    name: "pgloader",
    type: "http",
    url: "https://pgloader.readthedocs.io/en/latest/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://pgloader.readthedocs.io/en/latest/",
    urlPattern: "pgloader\\.readthedocs\\.io/en/latest/",
    urlExclude: "(genindex|search|_sources)\\.html",
  }),

  // ─── Postgres blogs & newsletters ──────────────────────────────

  // Query-plan / EXPLAIN deep-dives. Full blog archive via sitemap
  // (~228 posts under /blog/*); no RSS on the site. urlPattern drops the
  // /blog index page itself plus product/marketing pages in the sitemap.
  new DocSource({
    name: "pgmustard",
    type: "http",
    url: "https://www.pgmustard.com/blog",
    format: "html",
    discovery: "sitemap",
    discoveryUrl: "https://www.pgmustard.com/sitemap.xml",
    urlPattern: "pgmustard\\.com/blog/.+",
  }),

  // pganalyze engineering blog + "5mins of Postgres" series. No RSS
  // (/feed redirect-loops); sitemap-index.xml is advertised in robots.txt.
  new DocSource({
    name: "pganalyze-blog",
    type: "http",
    url: "https://pganalyze.com/blog",
    format: "html",
    discovery: "sitemap-index",
    discoveryUrl: "https://pganalyze.com/sitemap-index.xml",
    urlPattern: "pganalyze\\.com/blog/.+",
  }),

  // Community aggregator. RSS items are postgr.es shortlinks that
  // redirect to the original blog posts across the Postgres blogosphere
  // (~15-item rolling window - a "latest from the community" slice that
  // refreshes on each daily build, not an archive). `url` points at the
  // shortlink host (not planet.postgresql.org) so urlToPath derives
  // clean `p/<id>.md` paths instead of raw-URL `https:/postgr.es/...`.
  new DocSource({
    name: "planet-postgres",
    type: "http",
    url: "https://postgr.es/",
    format: "html",
    discovery: "rss",
    discoveryUrl: "https://planet.postgresql.org/rss20.xml",
    expectRedirects: true,
  }),

  // Weekly curated newsletter. RSS items link to self-hosted issue pages
  // (postgresweekly.com/issues/N) - recent window only; the full archive
  // is an HTML index, not a feed.
  new DocSource({
    name: "postgres-weekly",
    type: "http",
    url: "https://postgresweekly.com/",
    format: "html",
    discovery: "rss",
    discoveryUrl: "https://postgresweekly.com/rss",
  }),

  // ─── DuckDB ────────────────────────────────────────────────────

  // In-process analytical DB; reads/writes Parquet/CSV/JSON and Iceberg. Docs
  // are Jekyll markdown in duckdb-web; pin ONE version dir to avoid the
  // per-version duplication (docs/0.10 ... docs/2.0 all coexist in-repo).
  // Upstream dropped the moving docs/lts alias on 2026-10-20 (d72ca333, moved
  // to docs/1.4), so this is a hard pin: bump it when the site's
  // current_duckdb version in duckdb-web _config.yml moves (1.5 = Variegata).
  new DocSource({
    name: "duckdb",
    type: "git",
    url: "https://github.com/duckdb/duckdb-web",
    format: "markdown",
    paths: ["docs/1.5"],
    rootPath: "docs/1.5",
  }),

  // ─── PlanetScale ───────────────────────────────────────────────

  // MySQL/Postgres-compatible serverless DB platform. Docs are a Next.js site;
  // ingest via the docs sitemap as HTML (origin doesn't serve markdown).
  new DocSource({
    name: "planetscale",
    type: "http",
    url: "https://planetscale.com/docs",
    format: "html",
    discovery: "sitemap",
    discoveryUrl: "https://planetscale.com/docs/sitemap.xml",
    urlPattern: "planetscale\\.com/docs/",
  }),

  // ─── MySQL ─────────────────────────────────────────────────────

  // The MySQL Reference Manual is not published as markdown or in any
  // git repo — dev.mysql.com is HTML-only with no sitemap/llms.txt and
  // doesn't honour content negotiation. The single mirror-able form is
  // the GNU info build (texinfo), shipped as `mysql-X.info.zip`: one
  // 4MB archive unpacking to the complete manual (~2,400 nodes). The
  // `texinfo` discovery splits it into per-node markdown. Pinned to the
  // 8.4 LTS series; bump the URL for a newer LTS when one ships.
  new DocSource({
    name: "mysql",
    type: "http",
    url: "https://dev.mysql.com/doc/refman/8.4/en/",
    format: "markdown",
    discovery: "texinfo",
    discoveryUrl: "https://downloads.mysql.com/docs/mysql-8.4.info.zip",
    // Oracle's CDN 403s downloads.mysql.com from GitHub runner and some
    // residential IP ranges (observed 2026-08: every daily build failed
    // with HTTP 403). Fall back to a Wayback Machine capture; the manual
    // is stable enough that a snapshot beats an absent source.
    fallbackDiscoveryUrl:
      "https://web.archive.org/web/20260310101758if_/https://downloads.mysql.com/docs/mysql-8.4.info.zip",
    // The pinned capture never changes, and archive.org 429s it when the
    // nightly fetch hits it alongside the other capture sources (build 369,
    // 2026-12-10: five 429s in a row). Fetch it at most monthly like the
    // rhel9 captures; the previous copy is kept in between.
    minRefetchSeconds: 30 * 86_400,
    description: "MySQL 8.4 Reference Manual (from the GNU info build)",
  }),

  // ─── Debezium ───────────────────────────────────────────────

  // Change-data-capture platform. Docs are Antora-flavoured AsciiDoc in
  // the main repo (`documentation/`), not markdown — the `adoc` format
  // routes the git checkout through asciidoc-converter.ts, which renders
  // each page with Asciidoctor (resolving include::/ifdef/xref against
  // the on-disk partials) and converts to markdown. Connector config
  // property tables that Debezium generates from Java at build time are
  // absent from git; those few fragments don't appear in the mirror.
  new DocSource({
    name: "debezium",
    type: "git",
    url: "https://github.com/debezium/debezium",
    format: "adoc",
    paths: ["documentation"],
    rootPath: "documentation",
    description: "Debezium CDC connectors and platform",
  }),

  // (AWS sources moved to end of file — they're the slowest to fetch
  //  and we don't want them blocking faster sources in early batches.)

  // ─── Next.js ───────────────────────────────────────────────────────

  // llms-full.txt — entire docs in one file
  new DocSource({
    name: "nextjs",
    type: "http",
    url: "https://nextjs.org/docs/",
    format: "markdown",
    discovery: "llms-full",
    discoveryUrl: "https://nextjs.org/docs/llms-full.txt",
  }),

  // ─── Astro ─────────────────────────────────────────────────────────

  // Git sparse — Astro docs from withastro/docs repo (llms-full.txt removed)
  new DocSource({
    name: "astro",
    type: "git",
    url: "https://github.com/withastro/docs",
    format: "mdx",
    paths: ["src/content/docs/en"],
    rootPath: "src/content/docs/en",
  }),

  // ─── MCP (Model Context Protocol) ─────────────────────────────────

  // llms.txt lists individual .md page URLs
  new DocSource({
    name: "mcp",
    type: "http",
    url: "https://modelcontextprotocol.io/",
    format: "markdown",
    discovery: "llms-txt",
    discoveryUrl: "https://modelcontextprotocol.io/llms.txt",
  }),

  // ─── Fly.io ────────────────────────────────────────────────────────

  // Fly moved its docs to docs.fly.io (Mintlify) in 2026-10; fly.io/docs/*
  // 301s there and fly.io/sitemap.xml no longer lists any doc page. The
  // Mintlify llms-full.txt is one ~2.8MB dump with `# Title` + `Source:`
  // per page (~890 pages), split by splitSourceLineStyle.
  new DocSource({
    name: "flyio",
    type: "http",
    url: "https://docs.fly.io/",
    format: "markdown",
    discovery: "llms-full",
    discoveryUrl: "https://docs.fly.io/llms-full.txt",
  }),

  // ─── Tailwind CSS ──────────────────────────────────────────────────

  // MDX docs from the tailwindcss.com repo
  new DocSource({
    name: "tailwindcss",
    type: "git",
    url: "https://github.com/tailwindlabs/tailwindcss.com",
    format: "mdx",
    paths: ["src"],
    rootPath: "src",
  }),

  // ─── Rust ──────────────────────────────────────────────────────────

  // The Rust Programming Language book — markdown from the official repo
  new DocSource({
    name: "rust-book",
    type: "git",
    url: "https://github.com/rust-lang/book",
    format: "markdown",
    paths: ["src"],
    rootPath: "src",
  }),

  // Embedded and systems Rust references (docs-ssh#45): the bare-metal
  // firmware's startup, linker scripts, volatile MMIO, inline asm and target
  // options. mdBook sources straight from git; Apache-2.0 / CC-BY-SA.
  new DocSource({
    name: "rust-embedded-book",
    type: "git",
    url: "https://github.com/rust-embedded/book",
    format: "markdown",
    paths: ["src"],
    rootPath: "src",
    tags: ["languages", "hardware"],
    description: "The Embedded Rust Book",
  }),
  new DocSource({
    name: "embedonomicon",
    type: "git",
    url: "https://github.com/rust-embedded/embedonomicon",
    format: "markdown",
    paths: ["src"],
    rootPath: "src",
    tags: ["languages", "hardware"],
    description: "The Embedonomicon: no_std startup, linker scripts, vector tables, panic handlers",
  }),
  new DocSource({
    name: "rust-nomicon",
    type: "git",
    url: "https://github.com/rust-lang/nomicon",
    format: "markdown",
    paths: ["src"],
    rootPath: "src",
    tags: ["languages"],
    description: "The Rustonomicon: unsafe Rust, atomics, repr, FFI",
  }),
  new DocSource({
    name: "rust-reference",
    type: "git",
    url: "https://github.com/rust-lang/reference",
    format: "markdown",
    paths: ["src"],
    rootPath: "src",
    tags: ["languages"],
    description: "The Rust Reference: language semantics, inline asm, attributes, memory model",
  }),
  new DocSource({
    name: "rustc-book",
    type: "git",
    url: "https://github.com/rust-lang/rust",
    format: "markdown",
    paths: ["src/doc/rustc/src"],
    rootPath: "src/doc/rustc/src",
    tags: ["languages"],
    description: "The rustc book: codegen and linker options, platform support (thumbv7em, riscv32imac), targets, lints",
  }),
  new DocSource({
    name: "cargo-book",
    type: "git",
    url: "https://github.com/rust-lang/cargo",
    format: "markdown",
    paths: ["doc/book/src"],
    rootPath: "doc/book/src",
    tags: ["languages"],
    description: "The Cargo book",
  }),
  // Adjacent runtimes and a Rust keyboard firmware, for comparison only.
  new DocSource({
    name: "embassy-book",
    type: "git",
    url: "https://github.com/embassy-rs/embassy",
    format: "txt",
    txtExtensions: ["adoc"],
    paths: ["docs/pages"],
    tags: ["languages", "hardware"],
    description: "Embassy book (AsciiDoc source): executor, time, HALs, project structure",
  }),
  new DocSource({
    name: "rtic-book",
    type: "git",
    url: "https://github.com/rtic-rs/rtic",
    format: "markdown",
    paths: ["book/en/src"],
    rootPath: "book/en/src",
    tags: ["languages", "hardware"],
    description: "The RTIC book (Real-Time Interrupt-driven Concurrency)",
  }),
  new DocSource({
    name: "rmk-docs",
    type: "git",
    url: "https://github.com/rmk-rs/rmk",
    format: "mdx",
    paths: ["docs/docs/main/docs"],
    rootPath: "docs/docs/main/docs",
    tags: ["hardware"],
    description: "RMK Rust keyboard firmware docs: configuration, features, migration",
  }),

  // Architecture references (docs-ssh#44, docs-ssh#41): RISC-V specs (CC-BY-4.0,
  // AsciiDoc source as fenced text), CMSIS 6 docs (Apache-2.0) and the nrfx
  // drivers the nRF firmware is audited against (BSD-3-Clause). Arm's own
  // architecture PDFs (ARMv7-M ARM, Cortex-M TRMs, ADIv5) are not mirrored: no
  // free-download redistribution terms were found (docs-ssh#44).
  new DocSource({
    name: "riscv-isa-manual",
    type: "git",
    url: "https://github.com/riscv/riscv-isa-manual",
    format: "txt",
    txtExtensions: ["adoc"],
    paths: ["src"],
    tags: ["hardware", "standards"],
    description: "RISC-V ISA manual (unprivileged and privileged), AsciiDoc source",
  }),
  new DocSource({
    name: "riscv-debug-spec",
    type: "git",
    url: "https://github.com/riscv/riscv-debug-spec",
    format: "txt",
    txtExtensions: ["adoc"],
    paths: [
      "preface.adoc",
      "introduction.adoc",
      "overview.adoc",
      "debug_module.adoc",
      "dtm.adoc",
      "jtagdtm.adoc",
      "Sdext.adoc",
      "Sdtrig.adoc",
      "debugger_implementation.adoc",
      "implementations.adoc",
      "future.adoc",
    ],
    tags: ["hardware", "standards"],
    description: "RISC-V External Debug Support spec (debug module, DTM, triggers), AsciiDoc source",
  }),
  new DocSource({
    name: "riscv-psabi",
    type: "git",
    url: "https://github.com/riscv-non-isa/riscv-elf-psabi-doc",
    format: "txt",
    txtExtensions: ["adoc", "md"],
    paths: [
      "README.md",
      "introduction.adoc",
      "riscv-abi.adoc",
      "riscv-cc.adoc",
      "riscv-elf.adoc",
      "riscv-dwarf.adoc",
      "riscv-atomic.adoc",
      "riscv-rtabi.adoc",
    ],
    tags: ["hardware", "standards"],
    description: "RISC-V ELF psABI: calling convention, relocations, gp, DWARF, atomics",
  }),
  new DocSource({
    name: "cmsis-docs",
    type: "git",
    url: "https://github.com/ARM-software/CMSIS_6",
    format: "markdown",
    paths: ["CMSIS/Documentation", "README.md"],
    tags: ["hardware", "standards"],
    description: "CMSIS 6 documentation sources: Core, CMSIS-DAP, RTOS, drivers",
  }),
  new DocSource({
    name: "nrfx-src",
    type: "git",
    url: "https://github.com/NordicSemiconductor/nrfx",
    format: "txt",
    txtExtensions: ["c", "h", "md", "dox"],
    paths: ["drivers/src", "drivers/include", "hal", "doc", "README.md", "CHANGELOG.md"],
    tags: ["hardware"],
    description: "nrfx drivers and HAL source (BSD-3-Clause), per-chip doc pages, errata list, migration guide",
  }),

  // Debug, emulation and reverse-engineering tool docs (docs-ssh#49): SWD work,
  // the Unicorn-based firmware simulators, linker scripts and image inspection.
  // GNU manuals are split-node makeinfo HTML (toc discovery over the index page).
  new DocSource({
    name: "openocd",
    type: "http",
    url: "https://openocd.org/doc/html/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://openocd.org/doc/html/index.html",
    urlPattern: "openocd\\.org/doc/html/[^/]+\\.html$",
    tags: ["hardware", "cli-tools"],
    description: "OpenOCD user guide: adapters, targets, flash, GDB server, TCL commands",
  }),
  new DocSource({
    name: "gdb-manual",
    type: "http",
    url: "https://sourceware.org/gdb/current/onlinedocs/gdb.html/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://sourceware.org/gdb/current/onlinedocs/gdb.html/index.html",
    urlPattern: "onlinedocs/gdb\\.html/[^/]+\\.html$",
    tags: ["hardware", "cli-tools"],
    description: "Debugging with GDB (current manual)",
  }),
  new DocSource({
    name: "gnu-ld",
    type: "http",
    url: "https://sourceware.org/binutils/docs/ld/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://sourceware.org/binutils/docs/ld/index.html",
    urlPattern: "binutils/docs/ld/[^/]+\\.html$",
    tags: ["hardware", "cli-tools"],
    description: "GNU ld manual: linker scripts, MEMORY and SECTIONS, options",
  }),
  new DocSource({
    name: "gnu-binutils",
    type: "http",
    url: "https://sourceware.org/binutils/docs/binutils/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://sourceware.org/binutils/docs/binutils/index.html",
    urlPattern: "binutils/docs/binutils/[^/]+\\.html$",
    tags: ["hardware", "cli-tools"],
    description: "GNU binutils manual: objdump, nm, objcopy, readelf, size",
  }),
  new DocSource({
    name: "llvm-tools-docs",
    type: "git",
    url: "https://github.com/llvm/llvm-project",
    format: "txt",
    txtExtensions: ["rst", "md"],
    paths: ["llvm/docs/CommandGuide", "lld/docs"],
    tags: ["hardware", "cli-tools"],
    description: "LLVM command guides (llvm-objdump, llvm-nm, llvm-objcopy, ...) and lld docs (RST/MD source)",
  }),
  new DocSource({
    name: "sigrok-wiki",
    type: "http",
    url: "https://sigrok.org/wiki/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://sigrok.org/wiki/Special:AllPages",
    urlPattern: "sigrok\\.org/wiki/[^:?#]+$",
    tags: ["hardware", "cli-tools"],
    description: "sigrok wiki: PulseView, fx2lafw, protocol decoders, supported hardware",
  }),
  new DocSource({
    name: "unicorn-docs",
    type: "git",
    url: "https://github.com/unicorn-engine/unicorn",
    format: "markdown",
    paths: ["docs", "README.md"],
    tags: ["hardware", "cli-tools"],
    description: "Unicorn engine docs: hooks, build, FAQ, testing",
  }),
  new DocSource({
    name: "unicorn-py-src",
    type: "git",
    url: "https://github.com/unicorn-engine/unicorn",
    format: "txt",
    paths: ["bindings/python/unicorn"],
    tags: ["hardware", "cli-tools"],
    description: "Unicorn Python binding source (uc.py, constants): ctl_* options, hooks, memory mapping",
  }),
  new DocSource({
    name: "capstone-docs",
    type: "git",
    url: "https://github.com/capstone-engine/capstone",
    format: "markdown",
    paths: ["docs", "README.md"],
    tags: ["hardware", "cli-tools"],
    description: "Capstone disassembly framework: architecture notes, v6 release guide",
  }),
  new DocSource({
    name: "qemu-system-docs",
    type: "git",
    url: "https://github.com/qemu/qemu",
    format: "txt",
    txtExtensions: ["rst"],
    paths: [
      "docs/system/arm",
      "docs/system/riscv",
      "docs/system/gdb.rst",
      "docs/system/invocation.rst",
      "docs/system/monitor.rst",
      "docs/system/images.rst",
    ],
    tags: ["hardware", "cli-tools"],
    description: "QEMU system emulation docs subset (Arm, RISC-V, GDB stub, invocation, monitor), RST source",
  }),
  new DocSource({
    name: "renode-docs",
    type: "git",
    url: "https://github.com/renode/renode-docs",
    format: "markdown",
    paths: ["source"],
    rootPath: "source",
    tags: ["hardware", "cli-tools"],
    description: "Renode documentation: platforms, peripherals, scripting, debugging, host integration",
  }),
  new DocSource({
    name: "openocd-nuvoton-src",
    type: "git",
    url: "https://github.com/OpenNuvoton/OpenOCD-Nuvoton",
    format: "txt",
    txtExtensions: ["cfg", "c"],
    paths: [
      "src/flash/nor/numicro.c",
      "src/jtag/drivers/nulink_usb.c",
      "tcl/interface/nulink.cfg",
      "tcl/target/numicroM0.cfg",
      "tcl/target/numicroM23.cfg",
      "tcl/target/numicroM23_NS.cfg",
    ],
    tags: ["hardware", "cli-tools"],
    description: "OpenOCD-Nuvoton: NuMicro flash driver, Nu-Link USB driver and target/interface configs",
  }),

  // ─── Erfi's Blogs ───────────────────────────────────────────────────

  // Technical blog — Astro Starlight site with MDX docs
  new DocSource({
    name: "erfi-technical-blog",
    type: "git",
    url: "https://github.com/erfianugrah/lexicanum",
    format: "mdx",
    paths: ["src/content/docs"],
    rootPath: "src/content/docs",
    // Published by Astro Starlight at https://erfi.dev, whose URL scheme
    // does not mirror src/content/docs (see public-urls.ts).
    publicUrl: lexicanumPublicUrl,
  }),

  // Personal blog — Astro photography & writing site with MDX content
  new DocSource({
    name: "erfi-personal-blog",
    type: "git",
    url: "https://github.com/erfianugrah/revista-3",
    format: "mdx",
    paths: ["src/content"],
    rootPath: "src/content",
  }),

  // ─── Docker ──────────────────────────────────────────────────────

  // Git sparse — Hugo source for docs.docker.com (1.2k+ md files)
  new DocSource({
    name: "docker",
    type: "git",
    url: "https://github.com/docker/docs",
    format: "markdown",
    paths: ["content"],
    rootPath: "content",
  }),

  // ─── Shadcn/UI ─────────────────────────────────────────────────

  // Git sparse — component docs are MDX in apps/v4/content
  new DocSource({
    name: "shadcn",
    type: "git",
    url: "https://github.com/shadcn-ui/ui",
    format: "mdx",
    paths: ["apps/v4/content"],
    rootPath: "apps/v4/content",
  }),

  // ─── Kubernetes ────────────────────────────────────────────────

  // Markdown docs from the official website repo
  new DocSource({
    name: "kubernetes",
    type: "git",
    url: "https://github.com/kubernetes/website",
    format: "markdown",
    paths: ["content/en/docs"],
    rootPath: "content/en/docs",
  }),

  // ─── Traefik ───────────────────────────────────────────────────

  // Markdown docs from the traefik repo
  new DocSource({
    name: "traefik",
    type: "git",
    url: "https://github.com/traefik/traefik",
    format: "markdown",
    paths: ["docs/content"],
    rootPath: "docs/content",
  }),

  // ─── Caddy ─────────────────────────────────────────────────────

  // Markdown docs from the caddyserver website repo
  new DocSource({
    name: "caddy",
    type: "git",
    url: "https://github.com/caddyserver/website",
    format: "markdown",
    paths: ["src/docs/markdown"],
    rootPath: "src/docs/markdown",
  }),

  // ─── Caddy cache-handler ─────────────────────────────────────────

  // caddyserver/cache-handler - the stable Caddy module build of Souin
  // (RFC-compliant distributed HTTP caching for Caddy). The repo's docs
  // are the root README (full Caddyfile/JSON configuration reference,
  // cache keys, invalidation, stale, storage backends) so no sparse
  // paths - walk the whole (tiny) clone.
  new DocSource({
    name: "caddy-cache-handler",
    type: "git",
    url: "https://github.com/caddyserver/cache-handler",
    format: "markdown",
  }),

  // ─── Souin ───────────────────────────────────────────────────────

  // Hugo docs content from the darkweak/souin repo - introduction,
  // quickstart, the full configuration reference, per-middleware pages
  // (Caddy, Traefik, Gin, Echo, Fiber, and other Go frameworks),
  // storage backends (Redis, Olric, Badger, Nuts, Etcd, NATS, Otter,
  // SimpleFS, ...), and use-case guides (WordPress-with-Caddy,
  // API Platform). The repo-root README is a monolith duplicate of the
  // same material, so the website content tree is the canonical set.
  new DocSource({
    name: "souin",
    type: "git",
    url: "https://github.com/darkweak/souin",
    format: "markdown",
    paths: ["docs/website/content"],
    rootPath: "docs/website/content",
  }),

  // ─── Varnish ───────────────────────────────────────────────────

  // Scrape of www.varnish.org (the Varnish Cache project site). The
  // tutorials exist only there, so the rendered Hugo site is the ingestion
  // path. Pages come from the section feeds: by 2027-01 the sitemap listed
  // the reference under /docs/_index/ and left the users guide out.
  // Release notes and security advisories are out of scope.
  new DocSource({
    name: "varnish",
    type: "http",
    url: "https://www.varnish.org/",
    format: "html",
    discovery: "rss",
    discoveryUrl:
      "https://www.varnish.org/docs/tutorials/index.xml https://www.varnish.org/docs/users-guide/index.xml " +
      "https://www.varnish.org/docs/reference/index.xml https://www.varnish.org/docs/install-guide/index.xml",
    urlPattern: "www\\.varnish\\.org/docs/(tutorials|users-guide|reference|install-guide)/",
    urlExclude: "/tags/",
  }),

  // ─── Squid ───────────────────────────────────────────────────────

  // The Squid wiki (wiki.squid-cache.org) is a Jekyll site built from
  // this repo - 400+ markdown pages: Features, ConfigExamples,
  // KnowledgeBase, cache configuration and tuning.
  new DocSource({
    name: "squid",
    type: "git",
    url: "https://github.com/squid-cache/squid-cache.github.io",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // ─── nginx ─────────────────────────────────────────────────────

  // Sitemap scrape of nginx.org/en/docs - module directive references
  // (ngx_http_proxy/fastcgi/uwsgi/scgi/memcached modules carry all the
  // cache directives), beginners guide, how-tos, admin topics.
  // NOTE: nginx.org's sitemap locs use the http:// scheme while the
  // site is https - urlToPath's same-host pathname fallback keeps
  // output paths clean; fetches land on https via 301 redirect.
  new DocSource({
    name: "nginx",
    type: "http",
    url: "https://nginx.org/",
    format: "html",
    discovery: "sitemap",
    discoveryUrl: "https://nginx.org/sitemap.xml",
    urlPattern: "nginx\\.org/en/docs/.+",
  }),

  // ─── Apache Traffic Server ───────────────────────────────────────

  // ATS is a major caching proxy. Docs are Sphinx (no sitemap, no RST
  // support), and `toc` discovery is single-level, so an explicit list
  // of the caching-relevant admin-guide pages: cache basics, hierarchical
  // caching, storage, the cache.config/hosting.config/volume.config/
  // storage.config/records.yaml file references, and cache logging/stats.
  new DocSource({
    name: "apache-traffic-server",
    type: "http",
    url: "https://docs.trafficserver.apache.org/",
    format: "html",
    urls: [
      "https://docs.trafficserver.apache.org/admin-guide/configuration/cache-basics.en.html",
      "https://docs.trafficserver.apache.org/admin-guide/configuration/hierarchical-caching.en.html",
      "https://docs.trafficserver.apache.org/admin-guide/configuring-traffic-server.en.html",
      "https://docs.trafficserver.apache.org/admin-guide/storage/index.en.html",
      "https://docs.trafficserver.apache.org/admin-guide/files/cache.config.en.html",
      "https://docs.trafficserver.apache.org/admin-guide/files/hosting.config.en.html",
      "https://docs.trafficserver.apache.org/admin-guide/files/volume.config.en.html",
      "https://docs.trafficserver.apache.org/admin-guide/files/storage.config.en.html",
      "https://docs.trafficserver.apache.org/admin-guide/files/records.yaml.en.html",
      "https://docs.trafficserver.apache.org/admin-guide/logging/cache-results.en.html",
      "https://docs.trafficserver.apache.org/admin-guide/monitoring/statistics/core/cache.en.html",
    ],
  }),

  // ─── HTTP caching RFCs ───────────────────────────────────────────

  // The authoritative HTTP caching specifications (rfc-editor HTML):
  // 9110 Semantics, 9111 Caching, 5861 stale-while-revalidate/
  // stale-if-error, 8246 immutable, 9211 Cache-Status, 9213 targeted
  // cache control.
  new DocSource({
    name: "http-caching-rfcs",
    type: "http",
    url: "https://www.rfc-editor.org/",
    format: "html",
    urls: [
      "https://www.rfc-editor.org/rfc/rfc9110.html",
      "https://www.rfc-editor.org/rfc/rfc9111.html",
      "https://www.rfc-editor.org/rfc/rfc5861.html",
      "https://www.rfc-editor.org/rfc/rfc8246.html",
      "https://www.rfc-editor.org/rfc/rfc9211.html",
      "https://www.rfc-editor.org/rfc/rfc9213.html",
    ],
  }),

  // ─── HTTP caching tutorial (mnot) ────────────────────────────────

  // Mark Nottingham's classic "Caching Tutorial for Web Authors and
  // Webmasters" (mnot is the HTTPbis co-chair). Single 50KB page.
  new DocSource({
    name: "http-caching-tutorial",
    type: "http",
    url: "https://mnot.net/cache_docs/",
    format: "html",
    urls: ["https://mnot.net/cache_docs/"],
  }),

  // ─── Neovim ────────────────────────────────────────────────────

  // HTML docs from sitemap — vimdoc format in git, HTML is cleaner
  new DocSource({
    name: "neovim",
    type: "http",
    url: "https://neovim.io/doc/user/",
    format: "html",
    discovery: "sitemap",
    discoveryUrl: "https://neovim.io/sitemap.xml",
    urlPattern: "neovim\\.io/doc/user/.+",
  }),

  // ─── Starlight (Astro) ───────────────────────────────────────

  // MDX docs from the withastro/starlight repo (includes translations)
  new DocSource({
    name: "starlight",
    type: "git",
    url: "https://github.com/withastro/starlight",
    format: "mdx",
    paths: ["docs/src/content/docs"],
    rootPath: "docs/src/content/docs",
  }),

  // ─── Mermaid ───────────────────────────────────────────────────

  // Markdown docs from the mermaid monorepo. v13 (upstream 0157ef73d,
  // 2026-11-02) deleted the v12 tree packages/mermaid/src/docs; the
  // VitePress site source is packages/docs now (v13/docs holds ADRs and
  // agent notes, not user docs).
  new DocSource({
    name: "mermaid",
    type: "git",
    url: "https://github.com/mermaid-js/mermaid",
    format: "markdown",
    paths: ["packages/docs"],
    rootPath: "packages/docs",
  }),

  // ─── Quarto ─────────────────────────────────────────────────

  // llms.txt — Quarto publishing system docs (329 pages as text/markdown)
  new DocSource({
    name: "quarto",
    type: "http",
    url: "https://quarto.org/docs/",
    format: "markdown",
    discovery: "llms-txt",
    discoveryUrl: "https://quarto.org/llms.txt",
  }),

  // ─── Docs craft & technical writing ─────────────────────────────

  // The Diataxis documentation framework (tutorials / how-to / reference /
  // explanation). Sphinx on ReadTheDocs; the sitemap lists only the
  // homepage, so scrape the index TOC instead - the whole site is ~20
  // long-form pages, all linked from it. RTD honours markdown content
  // negotiation, so pages arrive preNormalised. /pl/ is the Polish
  // translation; genindex/search are Sphinx utility pages.
  new DocSource({
    name: "diataxis",
    type: "http",
    url: "https://diataxis.fr/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://diataxis.fr/",
    urlExclude: "diataxis\\.fr/(pl/|genindex|search)",
  }),

  // Write the Docs documentation guide. Sphinx/RTD like diataxis (markdown
  // via content negotiation), but the /guide/ index links only its section
  // pages, not the writing/* subpages, and the sitemap lists just the
  // homepage - so enumerate the (small, stable) page set explicitly.
  new DocSource({
    name: "writethedocs-guide",
    type: "http",
    url: "https://www.writethedocs.org/guide/",
    format: "html",
    urls: [
      "https://www.writethedocs.org/guide/",
      "https://www.writethedocs.org/guide/about/",
      "https://www.writethedocs.org/guide/about/alternatives/",
      "https://www.writethedocs.org/guide/about/community/",
      "https://www.writethedocs.org/guide/about/vision/",
      "https://www.writethedocs.org/guide/api/api-documentation-tools/",
      "https://www.writethedocs.org/guide/choosing-tools/",
      "https://www.writethedocs.org/guide/contributing/",
      "https://www.writethedocs.org/guide/doc-ops/",
      "https://www.writethedocs.org/guide/docs-as-code/",
      "https://www.writethedocs.org/guide/imposter/",
      "https://www.writethedocs.org/guide/seo/",
      "https://www.writethedocs.org/guide/starting/",
      "https://www.writethedocs.org/guide/tools/",
      "https://www.writethedocs.org/guide/tools/sphinx-community/",
      "https://www.writethedocs.org/guide/tools/sphinx-themes/",
      "https://www.writethedocs.org/guide/tools/sphinx/",
      "https://www.writethedocs.org/guide/tools/testing/",
      "https://www.writethedocs.org/guide/ux-writing/",
      "https://www.writethedocs.org/guide/writing/accessibility/",
      "https://www.writethedocs.org/guide/writing/asciidoc/",
      "https://www.writethedocs.org/guide/writing/beginners-guide-to-docs/",
      "https://www.writethedocs.org/guide/writing/docs-principles/",
      "https://www.writethedocs.org/guide/writing/markdown/",
      "https://www.writethedocs.org/guide/writing/mindshare/",
      "https://www.writethedocs.org/guide/writing/reStructuredText/",
      "https://www.writethedocs.org/guide/writing/reducing-bias/",
      "https://www.writethedocs.org/guide/writing/style-guides/",
      "https://www.writethedocs.org/guide/writing/support-team/",
      "https://www.writethedocs.org/guide/writing/xml/",
    ],
  }),

  // I'd Rather Be Writing - Tom Johnson's tech-writing site. The llms.txt
  // indexes ~345 pages: the book-length API documentation course
  // (learnapidoc, 186 pages), the AI courses, and selected blog posts.
  // Jekyll .html pages (no markdown negotiation) -> Turndown.
  new DocSource({
    name: "idratherbewriting",
    type: "http",
    url: "https://idratherbewriting.com/",
    format: "html",
    discovery: "llms-txt",
    discoveryUrl: "https://idratherbewriting.com/llms.txt",
  }),

  // Microsoft Writing Style Guide - the source repo behind
  // learn.microsoft.com/style-guide (~950 markdown files under styleguide/).
  new DocSource({
    name: "microsoft-style-guide",
    type: "git",
    url: "https://github.com/MicrosoftDocs/microsoft-style-guide",
    format: "markdown",
    paths: ["styleguide"],
    rootPath: "styleguide",
  }),

  // ─── Bun ───────────────────────────────────────────────────────

  // llms.txt with .md URLs. Bun moved to bun.com; bun.sh/llms.txt now lists
  // bun.com URLs, so `url` must be bun.com or every path keeps the full URL
  // (`https:/bun.com/docs/...`). The bare /docs/index.md and stale
  // /docs/bundler/executables.md entries 404 (the latter is absent from the sitemap).
  new DocSource({
    name: "bun",
    type: "http",
    url: "https://bun.com/docs/",
    format: "markdown",
    discovery: "llms-txt",
    discoveryUrl: "https://bun.com/llms.txt",
    urlExclude: "bun\\.com/docs/(index|bundler/executables)\\.md$",
  }),

  // ─── React ─────────────────────────────────────────────────────

  // llms.txt — complete React docs with .md URLs
  new DocSource({
    name: "react",
    type: "http",
    url: "https://react.dev/",
    format: "markdown",
    discovery: "llms-txt",
    discoveryUrl: "https://react.dev/llms.txt",
  }),

  // ─── Hono ──────────────────────────────────────────────────────

  // Git sparse — VitePress source for hono.dev (84 md files)
  new DocSource({
    name: "hono",
    type: "git",
    url: "https://github.com/honojs/website",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // ─── Zod ───────────────────────────────────────────────────────

  // llms.txt — TypeScript schema validation
  new DocSource({
    name: "zod",
    type: "http",
    url: "https://zod.dev/",
    format: "html",
    discovery: "llms-txt",
    discoveryUrl: "https://zod.dev/llms.txt",
  }),

  // ─── Drizzle ORM ──────────────────────────────────────────────

  // Git sparse — Astro Starlight source (247 mdx files)
  new DocSource({
    name: "drizzle",
    type: "git",
    url: "https://github.com/drizzle-team/drizzle-orm-docs",
    format: "mdx",
    paths: ["src/content/docs"],
    rootPath: "src/content/docs",
  }),

  // ─── TypeScript ────────────────────────────────────────────────

  // Handbook and reference from the TypeScript-Website repo
  new DocSource({
    name: "typescript",
    type: "git",
    url: "https://github.com/microsoft/TypeScript-Website",
    format: "markdown",
    paths: ["packages/documentation"],
    rootPath: "packages/documentation",
  }),

  // ─── K3s ───────────────────────────────────────────────────────

  // Git sparse — Docusaurus source for docs.k3s.io (68 md files)
  new DocSource({
    name: "k3s",
    type: "git",
    url: "https://github.com/k3s-io/docs",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // ─── Python ────────────────────────────────────────────────────

  // TOC-based discovery from the Python docs contents page
  new DocSource({
    name: "python",
    type: "http",
    url: "https://docs.python.org/3/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://docs.python.org/3/contents.html",
    urlPattern: "docs\\.python\\.org/3/(tutorial|library|reference|howto|faq)/",
    urlExclude: "(genindex|modindex|copyright|license|bugs|about)",
  }),

  // ─── Ansible ───────────────────────────────────────────────────

  // TOC-based — core Ansible docs from the index page
  new DocSource({
    name: "ansible",
    type: "http",
    url: "https://docs.ansible.com/projects/ansible/latest/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://docs.ansible.com/projects/ansible/latest/index.html",
    urlPattern: "docs\\.ansible\\.com/projects/ansible/latest/(getting_started|installation_guide|inventory_guide|command_guide|playbook_guide|vault_guide|module_plugin_guide|collections_guide|os_guide|tips_tricks|dev_guide|network|galaxy|reference_appendices)",
    urlExclude: "(porting_guides|roadmap|community|scenario_guides|collections/index|all_plugins)",
    // docs.ansible.com returns 429 to the docs-ssh User-Agent from
    // GitHub Actions IPs; a browser UA passes (verified 2026-09-09).
    userAgent: BROWSER_UA,
  }),

  // ─── OpenAPI Specs ──────────────────────────────────────────────

  // Cloudflare API — OpenAPI 3.x, monolithic JSON (>5MB)
  new DocSource({
    name: "cloudflare-api",
    type: "http",
    url: "https://developers.cloudflare.com/api/",
    format: "openapi",
    discovery: "openapi",
    discoveryUrl: "https://raw.githubusercontent.com/cloudflare/api-schemas/main/openapi.json",
  }),

  // Docker Engine API — Swagger 2.0, YAML
  new DocSource({
    name: "docker-api",
    type: "http",
    url: "https://docs.docker.com/reference/api/engine/",
    format: "openapi",
    discovery: "openapi",
    discoveryUrl: "https://raw.githubusercontent.com/moby/moby/master/api/swagger.yaml",
  }),

  // Kubernetes API — Swagger 2.0, JSON (~4MB)
  new DocSource({
    name: "kubernetes-api",
    type: "http",
    url: "https://kubernetes.io/docs/reference/",
    format: "openapi",
    discovery: "openapi",
    discoveryUrl: "https://raw.githubusercontent.com/kubernetes/kubernetes/master/api/openapi-spec/swagger.json",
  }),

  // Supabase Management API — OpenAPI 3.0, JSON
  new DocSource({
    name: "supabase-api",
    type: "http",
    url: "https://supabase.com/docs/reference/api/",
    format: "openapi",
    discovery: "openapi",
    discoveryUrl: "https://raw.githubusercontent.com/supabase/supabase/master/apps/docs/spec/api_v1_openapi.json",
  }),

  // Supabase Auth API — OpenAPI 3.0, YAML
  new DocSource({
    name: "supabase-auth-api",
    type: "http",
    url: "https://supabase.com/docs/reference/auth/",
    format: "openapi",
    discovery: "openapi",
    discoveryUrl: "https://raw.githubusercontent.com/supabase/auth/master/openapi.yaml",
  }),

  // Fly.io Machines API, JSON. docs.machines.dev 301s to docs.fly.io since
  // 2026-10 and the old swagger/doc.json path 404s; the spec moved to
  // /api/machines/openapi.json (linked from the API reference page).
  new DocSource({
    name: "flyio-api",
    type: "http",
    url: "https://docs.fly.io/api/machines",
    format: "openapi",
    discovery: "openapi",
    discoveryUrl: "https://docs.fly.io/api/machines/openapi.json",
  }),

  // OpenAQ v3 API -- OpenAPI 3.1.0, JSON (~89KB, 39 paths, tagged "v3").
  new DocSource({
    name: "openaq-api",
    type: "http",
    url: "https://docs.openaq.org/api/",
    format: "openapi",
    discovery: "openapi",
    discoveryUrl: "https://api.openaq.org/openapi.json",
  }),

  // ─── MDN Web Docs ───────────────────────────────────────────────

  // Markdown docs from the mdn/content repo (English only)
  new DocSource({
    name: "mdn",
    type: "git",
    url: "https://github.com/mdn/content",
    format: "markdown",
    paths: ["files/en-us"],
    rootPath: "files/en-us",
  }),

  // ─── Gitea ───────────────────────────────────────────────────────

  // Git sparse — Hugo source for docs.gitea.com (56 md files)
  new DocSource({
    name: "gitea",
    type: "git",
    url: "https://github.com/go-gitea/docs",
    format: "markdown",
    paths: ["content"],
    rootPath: "content",
  }),

  // ─── Forgejo ────────────────────────────────────────────────────

  // Git sparse - Docusaurus source for forgejo.org/docs (Codeberg,
  // default branch `next`; 138 md files under docs/: user/, admin/,
  // contributor/). The gitea source covers the fork's shared heritage;
  // this carries Forgejo-specific surface (forgejo-cli, federation,
  // release notes).
  new DocSource({
    name: "forgejo",
    type: "git",
    url: "https://codeberg.org/forgejo/docs",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // ─── Authentik ─────────────────────────────────────────────────

  // MDX/MD docs from the goauthentik monorepo
  new DocSource({
    name: "authentik",
    type: "git",
    url: "https://github.com/goauthentik/authentik",
    format: "mdx",
    paths: ["website/docs"],
    rootPath: "website/docs",
  }),

  // ─── Keycloak ──────────────────────────────────────────────────

  // Sitemap — OIDC/SAML IdP guides (server, HA, securing apps, etc.)
  new DocSource({
    name: "keycloak",
    type: "http",
    url: "https://www.keycloak.org/",
    format: "html",
    discovery: "sitemap",
    discoveryUrl: "https://www.keycloak.org/sitemap.xml",
    urlPattern:
      "keycloak\\.org/(server|getting-started|high-availability|securing-apps|operator|observability|ui-customization|migration)/",
  }),

  // ─── Better Auth ───────────────────────────────────────────────

  // Framework-agnostic TypeScript auth library. Fumadocs MDX content in-repo.
  new DocSource({
    name: "better-auth",
    type: "git",
    url: "https://github.com/better-auth/better-auth",
    format: "mdx",
    paths: ["docs/content/docs"],
    rootPath: "docs/content/docs",
  }),

  // ─── Clerk ─────────────────────────────────────────────────────

  // Auth / user-management platform. MDX docs in clerk/clerk-docs under docs/
  // (the separate clerk-typedoc/ tree is excluded by the sparse path).
  new DocSource({
    name: "clerk",
    type: "git",
    url: "https://github.com/clerk/clerk-docs",
    format: "mdx",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // ─── OpenID Connect ───────────────────────────────────────────

  // OIDC spec pages — direct URLs (sitemap unreliable, CDATA parse errors)
  new DocSource({
    name: "openid",
    type: "http",
    url: "https://openid.net/",
    format: "html",
    urls: [
      "https://openid.net/specs/openid-connect-core-1_0.html",
      "https://openid.net/specs/openid-connect-discovery-1_0.html",
      "https://openid.net/specs/openid-connect-registration-1_0.html",
      "https://openid.net/specs/openid-connect-rpinitiated-1_0.html",
      "https://openid.net/specs/openid-connect-frontchannel-1_0.html",
      "https://openid.net/specs/openid-connect-backchannel-1_0.html",
      "https://openid.net/specs/oauth-v2-multiple-response-types-1_0.html",
      "https://openid.net/specs/oauth-v2-form-post-response-mode-1_0.html",
      "https://openid.net/specs/openid-connect-session-1_0.html",
      "https://openid.net/specs/openid-federation-1_0.html",
    ],
  }),

  // ─── SAML 2.0 ─────────────────────────────────────────────────

  // OASIS SAML 2.0 specs — technical overview + core documents
  new DocSource({
    name: "saml",
    type: "http",
    url: "https://docs.oasis-open.org/",
    format: "html",
    urls: [
      "https://docs.oasis-open.org/security/saml/Post2.0/sstc-saml-tech-overview-2.0.html",
      "https://docs.oasis-open.org/security/saml/v2.0/sstc-saml-approved-errata-2.0.html",
    ],
  }),

  // ─── Terraform ─────────────────────────────────────────────────

  // MDX docs from the hashicorp/web-unified-docs repo (all versions)
  new DocSource({
    name: "terraform",
    type: "git",
    url: "https://github.com/hashicorp/web-unified-docs",
    format: "mdx",
    paths: ["content/terraform"],
    rootPath: "content/terraform",
  }),

  // --- DNS provider Terraform providers (docs/ dir) -------------

  // marcfrederick/terraform-provider-porkbun - official Terraform
  // provider for Porkbun domains + DNS records.
  new DocSource({
    name: "terraform-porkbun",
    type: "git",
    url: "https://github.com/marcfrederick/terraform-provider-porkbun",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // veksh/terraform-provider-godaddy-dns - GoDaddy DNS record
  // management. Individual-record granularity (not whole-zone
  // replacement).
  new DocSource({
    name: "terraform-godaddy",
    type: "git",
    url: "https://github.com/veksh/terraform-provider-godaddy-dns",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // namecheap/terraform-provider-namecheap - official Namecheap
  // Terraform provider. Domains, DNS records, nameservers.
  new DocSource({
    name: "terraform-namecheap",
    type: "git",
    url: "https://github.com/namecheap/terraform-provider-namecheap",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // namecheap/terraform-provider-spaceship - official Spaceship
  // Terraform provider. DNS record sets + domain settings.
  new DocSource({
    name: "terraform-spaceship",
    type: "git",
    url: "https://github.com/namecheap/terraform-provider-spaceship",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // ns1-terraform/terraform-provider-ns1 - NS1 (now IBM NS1
  // Connect) provider. Legacy website/docs/ dir format.
  new DocSource({
    name: "terraform-ns1",
    type: "git",
    url: "https://github.com/ns1-terraform/terraform-provider-ns1",
    format: "markdown",
    paths: ["website/docs"],
    rootPath: "website/docs",
  }),

  // --- OpenAPI Specs (continued) ---------------------------------

  // Gitea API — Swagger 2.0, JSON (live spec from gitea.com)
  new DocSource({
    name: "gitea-api",
    type: "http",
    url: "https://docs.gitea.com/api/",
    format: "openapi",
    discovery: "openapi",
    discoveryUrl: "https://gitea.com/swagger.v1.json",
  }),

  // Authentik API — OpenAPI 3.0, YAML
  new DocSource({
    name: "authentik-api",
    type: "http",
    url: "https://docs.goauthentik.io/developer-docs/api/",
    format: "openapi",
    discovery: "openapi",
    discoveryUrl:
      "https://raw.githubusercontent.com/goauthentik/authentik/main/schema.yml",
  }),

  // Keycloak Admin REST API — OpenAPI 3.0, YAML
  new DocSource({
    name: "keycloak-api",
    type: "http",
    url: "https://www.keycloak.org/docs-api/latest/rest-api/",
    format: "openapi",
    discovery: "openapi",
    discoveryUrl:
      "https://www.keycloak.org/docs-api/latest/rest-api/openapi.yaml",
  }),

  // Stripe API - OpenAPI 3.0, JSON (~7.5MB, ~414 paths, zero tags).
  // The spec carries no operation tags, so grouping falls back to the
  // path-derived resource name (see groupFromPath in
  // openapi-converter.ts) - /v1/charges/{id} lands in api/charges.md.
  new DocSource({
    name: "stripe-api",
    type: "http",
    url: "https://docs.stripe.com/api/",
    format: "openapi",
    discovery: "openapi",
    discoveryUrl:
      "https://raw.githubusercontent.com/stripe/openapi/master/openapi/spec3.json",
  }),

  // ─── Zsh ────────────────────────────────────────────────────────

  // TOC-based discovery — full manual as browsable HTML chapters
  new DocSource({
    name: "zsh",
    type: "http",
    url: "https://zsh.sourceforge.io/Doc/Release/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://zsh.sourceforge.io/Doc/Release/zsh_toc.html",
    urlPattern: "zsh\\.sourceforge\\.io/Doc/Release/",
    urlExclude:
      "(Concept-Index|Variables-Index|Options-Index|Functions-Index|Editor-Functions-Index|Style-and-Tag-Index|zsh_toc)\\.html",
  }),

  // ─── Oh My Zsh ────────────────────────────────────────────────

  // Public wiki repo — curated docs (FAQ, plugins overview, themes, etc.)
  new DocSource({
    name: "ohmyzsh",
    type: "git",
    url: "https://github.com/ohmyzsh/wiki",
    format: "markdown",
  }),

  // ─── Zinit ─────────────────────────────────────────────────────

  // Docusaurus wiki — guides, syntax, annexes, ecosystem plugins
  new DocSource({
    name: "zinit",
    type: "git",
    url: "https://github.com/z-shell/wiki",
    format: "mdx",
    paths: ["docs", "ecosystem", "community"],
  }),

  // ─── Powerlevel10k ─────────────────────────────────────────────

  // Markdown docs from the romkatv/powerlevel10k repo
  new DocSource({
    name: "powerlevel10k",
    type: "git",
    url: "https://github.com/romkatv/powerlevel10k",
    format: "markdown",
  }),

  // ─── WezTerm ───────────────────────────────────────────────────

  // Markdown docs from the wezterm/wezterm repo (634 files)
  new DocSource({
    name: "wezterm",
    type: "git",
    url: "https://github.com/wezterm/wezterm",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // ─── SOPS ──────────────────────────────────────────────────────

  // Sitemap — secrets management tool docs (comprehensive single-page)
  new DocSource({
    name: "sops",
    type: "http",
    url: "https://getsops.io/docs/",
    format: "html",
    discovery: "sitemap",
    discoveryUrl: "https://getsops.io/sitemap.xml",
    urlPattern: "getsops\\.io/docs/",
  }),

  // ─── age ───────────────────────────────────────────────────────

  // Markdown docs from the FiloSottile/age repo (README + spec)
  new DocSource({
    name: "age",
    type: "git",
    url: "https://github.com/FiloSottile/age",
    format: "markdown",
  }),

  // ─── Vault ───────────────────────────────────────────────────────

  // HashiCorp Vault. Docs moved out of hashicorp/vault into the
  // web-unified-docs monorepo, which carries every released version side
  // by side - pin to the current v2.x tree (docs + API reference) instead
  // of mirroring ~20 version dirs of near-duplicate content.
  new DocSource({
    name: "vault",
    type: "git",
    url: "https://github.com/hashicorp/web-unified-docs",
    format: "mdx",
    paths: [
      "content/vault/v2.x/content/docs",
      "content/vault/v2.x/content/api-docs",
    ],
    rootPath: "content/vault/v2.x/content",
  }),

  // ─── OpenBao ─────────────────────────────────────────────────────

  // Open-source Vault fork (LF Edge). Classic pre-migration HashiCorp
  // site layout inside the main repo; MDX docs, no separate api-docs dir.
  new DocSource({
    name: "openbao",
    type: "git",
    url: "https://github.com/openbao/openbao",
    format: "mdx",
    paths: ["website/content/docs"],
    rootPath: "website/content/docs",
  }),

  // ─── Infisical ───────────────────────────────────────────────────

  // Mintlify docs from the main monorepo (platform, CLI, SDKs,
  // integrations, self-hosting, API reference). paths enumerates the
  // content dirs to skip the docs/snippets partials (13 .mdx fragments
  // that are transcluded into pages, not pages themselves) and static
  // assets.
  new DocSource({
    name: "infisical",
    type: "git",
    url: "https://github.com/Infisical/infisical",
    format: "mdx",
    paths: [
      "docs/documentation",
      "docs/cli",
      "docs/integrations",
      "docs/self-hosting",
      "docs/api-reference",
      "docs/sdks",
      "docs/internals",
      "docs/changelog",
    ],
    rootPath: "docs",
  }),

  // ─── tmux ──────────────────────────────────────────────────────

  // GitHub wiki - curated guides (getting started, advanced use, FAQ, etc.)
  new DocSource({
    name: "tmux",
    type: "git",
    url: "https://github.com/tmux/tmux.wiki",
    format: "markdown",
  }),

  // ─── OpenCode ────────────────────────────────────────────────────

  // Git sparse - Astro Starlight V1 source; V2 docs live in ../content.
  new DocSource({
    name: "opencode",
    type: "git",
    url: "https://github.com/sst/opencode",
    format: "mdx",
    paths: ["services/site/src/docs/v1/content"],
    rootPath: "services/site/src/docs/v1/content",
  }),

  // ─── Pi (Earendil) ──────────────────────────────────────────────

  // Git sparse — earendil-works/pi monorepo. Site `pi.dev/docs/latest`
  // maps 1:1 to packages/coding-agent/docs/*.md; packages/agent/docs/
  // covers the underlying harness internals (hooks, durable runs,
  // observability). No llms.txt / sitemap; markdown straight from
  // source.
  new DocSource({
    name: "pi",
    type: "git",
    url: "https://github.com/earendil-works/pi",
    format: "markdown",
    // packages/agent/docs is gone upstream (2026-10); durable + env carry
    // the harness internals now.
    paths: ["packages/coding-agent/docs", "packages/durable/docs", "packages/env/docs"],
  }),

  // ─── Vitest ────────────────────────────────────────────────────

  // llms-full.txt — complete testing framework docs (~1.1MB)
  new DocSource({
    name: "vitest",
    type: "http",
    url: "https://vitest.dev/",
    format: "markdown",
    discovery: "llms-full",
    discoveryUrl: "https://vitest.dev/llms-full.txt",
  }),

  // ─── Vite ──────────────────────────────────────────────────────

  // llms-full.txt — build tool docs (~350KB)
  new DocSource({
    name: "vite",
    type: "http",
    url: "https://vite.dev/",
    format: "markdown",
    discovery: "llms-full",
    discoveryUrl: "https://vite.dev/llms-full.txt",
  }),

  // ─── Turborepo ─────────────────────────────────────────────────

  // Sitemap — monorepo build system (moved to turborepo.dev)
  new DocSource({
    name: "turborepo",
    type: "http",
    url: "https://turborepo.dev/docs/",
    format: "html",
    discovery: "sitemap",
    discoveryUrl: "https://turborepo.dev/sitemap.xml",
    urlPattern: "turborepo\\.dev/docs/",
  }),

  // ─── Deno ──────────────────────────────────────────────────────

  // llms-full.txt — complete runtime docs (~2MB)
  new DocSource({
    name: "deno",
    type: "http",
    url: "https://docs.deno.com/",
    format: "markdown",
    discovery: "llms-full",
    discoveryUrl: "https://docs.deno.com/llms-full.txt",
  }),

  // ─── Svelte / SvelteKit ────────────────────────────────────────

  // llms-full.txt — both Svelte + SvelteKit in one dump (~1MB)
  new DocSource({
    name: "svelte",
    type: "http",
    url: "https://svelte.dev/docs/",
    format: "markdown",
    discovery: "llms-full",
    discoveryUrl: "https://svelte.dev/llms-full.txt",
  }),

  // ─── TanStack ──────────────────────────────────────────────────

  // Git sparse — TanStack Query (React/Vue/Solid/Angular data fetching, 438 files)
  new DocSource({
    name: "tanstack-query",
    type: "git",
    url: "https://github.com/TanStack/query",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // Git sparse — TanStack Router + Start (type-safe routing + SSR, 237 files)
  new DocSource({
    name: "tanstack-router",
    type: "git",
    url: "https://github.com/TanStack/router",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // Git sparse — TanStack Table (headless table/grid, 75 files)
  new DocSource({
    name: "tanstack-table",
    type: "git",
    url: "https://github.com/TanStack/table",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // Git sparse — TanStack Form (type-safe forms, 213 files)
  new DocSource({
    name: "tanstack-form",
    type: "git",
    url: "https://github.com/TanStack/form",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // ─── Prettier ──────────────────────────────────────────────────

  // Git sparse — code formatter docs (24 md files in main repo)
  new DocSource({
    name: "prettier",
    type: "git",
    url: "https://github.com/prettier/prettier",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // ─── ESLint ────────────────────────────────────────────────────

  // Git sparse — rules, config, extension, integration docs (408 files)
  new DocSource({
    name: "eslint",
    type: "git",
    url: "https://github.com/eslint/eslint",
    format: "markdown",
    paths: ["docs/src/rules", "docs/src/use", "docs/src/extend", "docs/src/integrate"],
    rootPath: "docs/src",
  }),

  // ─── SQLite ────────────────────────────────────────────────────

  // TOC-based — all docs from the table of contents page
  new DocSource({
    name: "sqlite",
    type: "http",
    url: "https://www.sqlite.org/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://www.sqlite.org/docs.html",
    urlPattern: "sqlite\\.org/",
    urlExclude: "(chronology|changes|session|capi3ref|c3ref|src/|docsrc/|download)",
  }),

  // ─── Prometheus ────────────────────────────────────────────────

  // Sitemap — monitoring system docs (filter to /docs/)
  // Git sparse — monitoring system. Site is Next.js (HTML retention
  // was 26/173); the docs/ tree in the docs repo is canonical markdown.
  new DocSource({
    name: "prometheus",
    type: "git",
    url: "https://github.com/prometheus/docs",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // ─── OpenTelemetry ─────────────────────────────────────────────

  // Git sparse — Hugo source for opentelemetry.io (English docs only,
  // 406 md files)
  new DocSource({
    name: "opentelemetry",
    type: "git",
    url: "https://github.com/open-telemetry/opentelemetry.io",
    format: "markdown",
    paths: ["content/en/docs"],
    rootPath: "content/en/docs",
  }),

  // ─── Rspack ────────────────────────────────────────────────────

  // llms.txt — Rust-based bundler (~100 entries)
  new DocSource({
    name: "rspack",
    type: "http",
    url: "https://rspack.rs/",
    format: "html",
    discovery: "llms-txt",
    discoveryUrl: "https://rspack.rs/llms.txt",
    urlExclude: "/blog/",
  }),

  // ─── Effect ────────────────────────────────────────────────────

  // Effect - TypeScript effect system (concurrency, streams, schema).
  // Was http+llms-txt via effect.website/llms.txt until upstream dropped
  // it (the apex now 308s to www, which 404s). The docs are Starlight MDX
  // in the Effect-TS/website repo - fetch from git instead.
  new DocSource({
    name: "effect",
    type: "git",
    url: "https://github.com/Effect-TS/website",
    format: "mdx",
    paths: ["apps/web/src/content/docs/v3"],
    rootPath: "apps/web/src/content/docs/v3",
  }),

  // ─── Argo CD ───────────────────────────────────────────────────

  // Sitemap — GitOps CD for Kubernetes (~180 pages)
  // Git sparse — GitOps CD for Kubernetes. ReadTheDocs renders from
  // the docs/ tree of the main repo; pull from source instead.
  new DocSource({
    name: "argocd",
    type: "git",
    url: "https://github.com/argoproj/argo-cd",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // ─── Helm ──────────────────────────────────────────────────────

  // Git sparse — Kubernetes package manager (sitemap times out)
  new DocSource({
    name: "helm",
    type: "git",
    url: "https://github.com/helm/helm-www",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // ─── mise ──────────────────────────────────────────────────────

  // Git sparse — polyglot dev tool manager. Live site is JS-rendered
  // (live audit produced ~0 usable markdown via sitemap+Turndown);
  // canonical docs in repo are clean VitePress markdown.
  new DocSource({
    name: "mise",
    type: "git",
    url: "https://github.com/jdx/mise",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // ─── D2 ────────────────────────────────────────────────────────

  // Git sparse — diagramming language. Docs live in a separate repo
  // (terrastruct/d2-docs); main repo has none. Sitemap+Turndown of
  // d2lang.com produced low-quality output.
  new DocSource({
    name: "d2",
    type: "git",
    url: "https://github.com/terrastruct/d2-docs",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // ─── Grafana ───────────────────────────────────────────────────

  // Git sparse — observability platform. Live site is fully JS-rendered;
  // sitemap+Turndown produced 0 usable markdown across 708 pages
  // (HtmlNormaliser safety net retained the HTML, leaving them
  // unindexed). Canonical docs are Hugo markdown in the main repo.
  new DocSource({
    name: "grafana",
    type: "git",
    url: "https://github.com/grafana/grafana",
    format: "markdown",
    paths: ["docs/sources"],
    rootPath: "docs/sources",
  }),

  // ─── Grafana LGTM+ stack ───────────────────────────────────────
  // The rest of the Grafana Labs product line. The core `grafana`
  // source only covers these as *datasources configured inside
  // Grafana*; these pull the first-class product docs. All use the
  // same Hugo `docs/sources` layout as core Grafana, one version per
  // branch - except k6-docs, which bundles every released version in
  // one branch (v0.47.x ... + next), so we pull `next` (always-current
  // tip) to avoid mirroring N stale copies.

  // Git sparse - log aggregation (LogQL, operations, deployment).
  new DocSource({
    name: "loki",
    type: "git",
    url: "https://github.com/grafana/loki",
    format: "markdown",
    paths: ["docs/sources"],
    rootPath: "docs/sources",
  }),

  // Git sparse - distributed tracing backend (TraceQL, operations).
  new DocSource({
    name: "tempo",
    type: "git",
    url: "https://github.com/grafana/tempo",
    format: "markdown",
    paths: ["docs/sources"],
    rootPath: "docs/sources",
  }),

  // Git sparse - horizontally scalable Prometheus (long-term metrics).
  new DocSource({
    name: "mimir",
    type: "git",
    url: "https://github.com/grafana/mimir",
    format: "markdown",
    paths: ["docs/sources"],
    rootPath: "docs/sources",
  }),

  // Git sparse - continuous profiling backend.
  new DocSource({
    name: "pyroscope",
    type: "git",
    url: "https://github.com/grafana/pyroscope",
    format: "markdown",
    paths: ["docs/sources"],
    rootPath: "docs/sources",
  }),

  // Git sparse - OpenTelemetry Collector distribution (telemetry agent).
  new DocSource({
    name: "alloy",
    type: "git",
    url: "https://github.com/grafana/alloy",
    format: "markdown",
    paths: ["docs/sources"],
    rootPath: "docs/sources",
  }),

  // Git sparse - eBPF auto-instrumentation (zero-code observability).
  new DocSource({
    name: "beyla",
    type: "git",
    url: "https://github.com/grafana/beyla",
    format: "markdown",
    paths: ["docs/sources"],
    rootPath: "docs/sources",
  }),

  // Git sparse - load testing (JavaScript API, scenarios, extensions).
  // k6-docs bundles all versions in one branch; pull `next` only.
  new DocSource({
    name: "k6",
    type: "git",
    url: "https://github.com/grafana/k6-docs",
    format: "markdown",
    paths: ["docs/sources/k6/next"],
    rootPath: "docs/sources/k6/next",
  }),

  // Git sparse - on-call management. Upstream default branch is `dev`
  // (not main); the ingestor clones default HEAD so this resolves
  // automatically.
  new DocSource({
    name: "oncall",
    type: "git",
    url: "https://github.com/grafana/oncall",
    format: "markdown",
    paths: ["docs/sources"],
    rootPath: "docs/sources",
  }),

  // Git sparse - frontend observability web SDK (Faro).
  new DocSource({
    name: "faro",
    type: "git",
    url: "https://github.com/grafana/faro-web-sdk",
    format: "markdown",
    paths: ["docs/sources"],
    rootPath: "docs/sources",
  }),

  // ─── pnpm ──────────────────────────────────────────────────────

  // Git sparse — Docusaurus source for pnpm.io (111 md + 9 mdx files)
  new DocSource({
    name: "pnpm",
    type: "git",
    url: "https://github.com/pnpm/pnpm.io",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // ─── npm ───────────────────────────────────────────────────────

  // Git sparse — markdown content from npm/cli (commands, configuring-npm, using-npm)
  new DocSource({
    name: "npm",
    type: "git",
    url: "https://github.com/npm/cli",
    format: "markdown",
    paths: ["docs/lib/content"],
    rootPath: "docs/lib/content",
  }),

  // ─── Resend ────────────────────────────────────────────────────

  // llms.txt — email API for developers (~200 entries)
  new DocSource({
    name: "resend",
    type: "http",
    url: "https://resend.com/docs/",
    format: "html",
    discovery: "llms-txt",
    discoveryUrl: "https://resend.com/docs/llms.txt",
  }),

  // ----- Stripe -----------------------------------------------------

  // llms.txt - ~470 guides. Index links point directly at .md URLs
  // served as text/plain, so content negotiation never fires; declared
  // format "markdown" skips the HTML pass-1 converter and the pages
  // land as-is (same shape as git-sourced markdown). urlPattern drops
  // the dashboard/support/stripe.com links the index also lists.
  new DocSource({
    name: "stripe",
    type: "http",
    url: "https://docs.stripe.com/",
    format: "markdown",
    discovery: "llms-txt",
    discoveryUrl: "https://docs.stripe.com/llms.txt",
    urlPattern: "docs\\.stripe\\.com/.+\\.md",
  }),

  // ─── Let's Encrypt ─────────────────────────────────────────────

  // Sitemap-index — TLS CA docs (English sub-sitemap)
  // Git sparse — TLS CA. Site is Hugo with extensive l10n; pull just
  // English content from source.
  new DocSource({
    name: "letsencrypt",
    type: "git",
    url: "https://github.com/letsencrypt/website",
    format: "markdown",
    paths: ["content/en"],
    rootPath: "content/en",
  }),

  // ─── rclone ────────────────────────────────────────────────────

  // Git sparse — Hugo source for rclone.org (190 md files)
  new DocSource({
    name: "rclone",
    type: "git",
    url: "https://github.com/rclone/rclone",
    format: "markdown",
    paths: ["docs/content"],
    rootPath: "docs/content",
  }),

  // ─── Redis ─────────────────────────────────────────────────────

  // Sitemap — in-memory data store (docs-only sitemap, not marketing)
  // Git sparse — in-memory data store. Site is Hugo over Tailwind;
  // canonical content/ in repo is clean markdown.
  new DocSource({
    name: "redis",
    type: "git",
    url: "https://github.com/redis/docs",
    format: "markdown",
    paths: ["content"],
    rootPath: "content",
  }),

  // ─── GitLab ────────────────────────────────────────────────────

  // Sitemap-index — DevSecOps platform docs (English sub-sitemap)
  // URLs at docs.gitlab.com/{section}/ (no /ee/ prefix since 2025 restructure)
  new DocSource({
    name: "gitlab",
    type: "http",
    url: "https://docs.gitlab.com/",
    format: "html",
    discovery: "sitemap-index",
    discoveryUrl: "https://docs.gitlab.com/sitemap.xml",
    urlPattern: "docs\\.gitlab\\.com/",
    urlExclude: "(docs\\.gitlab\\.com/(ja-jp|releases)/)",
  }),

  // ─── GitHub Docs ───────────────────────────────────────────────

  // Git sparse clone — markdown content from the github/docs repo
  new DocSource({
    name: "github",
    type: "git",
    url: "https://github.com/github/docs",
    format: "markdown",
    paths: ["content"],
    rootPath: "content",
  }),

  // ─── Playwright ────────────────────────────────────────────────

  // Git sparse — Microsoft's Playwright docs source (178 md files)
  new DocSource({
    name: "playwright",
    type: "git",
    url: "https://github.com/microsoft/playwright",
    format: "markdown",
    paths: ["docs/src"],
    rootPath: "docs/src",
  }),

  // ─── FastAPI ───────────────────────────────────────────────────

  // Git sparse — MkDocs source for fastapi.tiangolo.com (English docs
  // only, 153 md files)
  new DocSource({
    name: "fastapi",
    type: "git",
    url: "https://github.com/fastapi/fastapi",
    format: "markdown",
    paths: ["docs/en"],
    rootPath: "docs/en",
  }),

  // ─── Go ────────────────────────────────────────────────────────

  // Git sparse — go.dev's Hugo source (90 md files in _content/doc).
  new DocSource({
    name: "go",
    type: "git",
    url: "https://github.com/golang/website",
    format: "markdown",
    paths: ["_content/doc"],
    rootPath: "_content/doc",
  }),

  // ─── WireGuard ─────────────────────────────────────────────────

  // Sitemap — fast VPN tunnel docs (~18 pages, dense content)
  new DocSource({
    name: "wireguard",
    type: "http",
    url: "https://www.wireguard.com/",
    format: "html",
    discovery: "sitemap",
    discoveryUrl: "https://www.wireguard.com/sitemap.xml",
  }),

  // strongSwan IPsec VPN - Sphinx HTML (the git repo ships reST, which
  // the pipeline can't convert), clean sitemap scoped to /docs/latest/.
  new DocSource({
    name: "strongswan",
    type: "http",
    url: "https://docs.strongswan.org/docs/latest/",
    format: "html",
    discovery: "sitemap",
    discoveryUrl: "https://docs.strongswan.org/sitemap.xml",
    urlPattern: "^https://docs\\.strongswan\\.org/docs/latest/",
    urlExclude: "(genindex|search)\\.html",
  }),

  // OpenVPN community docs - static HTML with its own scoped sitemap
  // (54 pages). Access Server docs live behind a JS portal and are not
  // fetchable. The openvpn.net WAF 503s any request carrying
  // `Accept: text/markdown` (200 without it), so negotiation is off.
  new DocSource({
    name: "openvpn",
    type: "http",
    url: "https://openvpn.net/community-docs/",
    format: "html",
    discovery: "sitemap",
    discoveryUrl: "https://openvpn.net/community-docs/sitemap.xml",
    urlPattern: "^https://openvpn\\.net/community-docs/",
    skipMarkdownNegotiation: true,
  }),

  // ─── Router firmware ─────────────────────────────────────────────

  // OpenWrt Wiki - DokuWiki with clean URLs. No XML sitemap and no git
  // mirror, so we BFS the `?do=index` namespace tree (dokuwiki
  // discovery). The wiki carries ~20 translation namespaces (top-level
  // lang codes) plus DokuWiki boilerplate (playground/talk/user) - all
  // excluded, which also prunes those subtrees from the crawl. Also
  // excluded: `packages` (27.5k auto-generated one-page-per-package
  // stubs - 97% of the raw crawl), `dataentry`/`tag` (auto-generated
  // device-data forms / tag indexes). What remains is the real doc
  // corpus: docs/faq/developers/releases + the `toh` Table of Hardware
  // subtree (one vendor namespace each, hence the raised crawl cap in
  // dokuwiki.ts). Verified: idx pages are server-rendered.
  new DocSource({
    name: "openwrt",
    type: "http",
    url: "https://openwrt.org/",
    format: "html",
    discovery: "dokuwiki",
    discoveryUrl: "https://openwrt.org/start?do=index",
    urlPattern: "^https://openwrt\\.org/",
    urlExclude:
      "openwrt\\.org/(ar|cs|de|es|fr|ga|hu|it|ja|jp|ko|pl|pt|pt-br|ru|tr|uk|zh|zh-cn|zh-tw|playground|talk|user|packages|dataentry|tag)/",
    pageConcurrency: 6,
    deadlineMs: 1_800_000,
  }),

  // DD-WRT Wiki - MediaWiki at wiki.dd-wrt.com (API under /wiki/,
  // articlepath /wiki/$1). The wiki is spam-infested, but the spam
  // pages all have "("-prefixed titles (sorts first in allpages;
  // verified 10/1048 pages) and encodeURIComponent leaves parens
  // unescaped, so the `wiki/\(` arm drops them. The %D[01] arm drops
  // Cyrillic-titled translation pages (UTF-8 Cyrillic encodes to
  // %D0/%D1 xx); their 9-bytes-per-char filenames also blow the 255-byte
  // filesystem filename cap (urlToPath now hash-truncates those, but
  // translated dupes are noise anyway).
  new DocSource({
    name: "ddwrt",
    type: "http",
    url: "https://wiki.dd-wrt.com/wiki/",
    format: "html",
    discovery: "mediawiki",
    discoveryUrl: "https://wiki.dd-wrt.com/wiki/api.php",
    urlPattern: "wiki\\.dd-wrt\\.com/wiki/",
    urlExclude:
      "(Special:|Talk:|User:|File:|Template:|Category:|Help:|MediaWiki:|wiki/\\(|%D[01][0-9A-F])",
    pageConcurrency: 6, // 15-wide burst trips ~14% connection failures on this shared host
  }),

  // FreshTomato Wiki - DokuWiki with doku.php PATH_INFO URLs. Original
  // Tomato docs (polarcloud.com) are dead; FreshTomato is the
  // maintained fork. Index tree is nearly flat (4 namespaces); drop
  // DokuWiki boilerplate namespaces. A Cloudflare managed challenge
  // (2026-12-03..05) had this on pinned Wayback captures; the list is in
  // git history (9a52e87, src/application/freshtomato-captures.ts) if the
  // challenge returns. `page` is the DokuWiki template's content div.
  new DocSource({
    name: "freshtomato",
    type: "http",
    url: "https://wiki.freshtomato.org/doku.php/",
    format: "html",
    discovery: "dokuwiki",
    discoveryUrl: "https://wiki.freshtomato.org/doku.php?do=index",
    urlPattern: "wiki\\.freshtomato\\.org/doku\\.php/",
    urlExclude: "doku\\.php/(playground|wiki)/",
    htmlContentClass: "page",
  }),

  // Turris user docs - CZ.NIC's OpenWrt-based router line (Omnia, MOX).
  // MkDocs markdown straight from the GitLab repo.
  new DocSource({
    name: "turris",
    type: "git",
    url: "https://gitlab.nic.cz/turris/user-docs",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // Asuswrt-Merlin firmware docs - the GitHub wiki is a plain git repo
  // of flat markdown files (clone with the .wiki suffix).
  new DocSource({
    name: "asuswrt-merlin",
    type: "git",
    url: "https://github.com/RMerl/asuswrt-merlin.ng.wiki",
    format: "markdown",
  }),

  // pfSense (Netgate) docs - Sphinx HTML, scoped sitemap (~996 pages:
  // manual, recipes, troubleshooting, release notes). No public git repo.
  new DocSource({
    name: "pfsense",
    type: "http",
    url: "https://docs.netgate.com/pfsense/en/latest/",
    format: "html",
    discovery: "sitemap",
    discoveryUrl: "https://docs.netgate.com/pfsense/en/latest/sitemap.xml",
    urlPattern: "^https://docs\\.netgate\\.com/pfsense/en/latest/",
    urlExclude: "/(404|genindex|search)\\.html$",
  }),

  // OPNsense docs - Sphinx HTML. Upstream sitemap.xml is malformed
  // (every <loc> embeds the build-version HTML in the path), so scrape
  // the full toctree from the index page instead (110+ pages).
  new DocSource({
    name: "opnsense",
    type: "http",
    url: "https://docs.opnsense.org/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://docs.opnsense.org/",
    urlPattern: "^https://docs\\.opnsense\\.org/",
    urlExclude: "(genindex|search)\\.html",
  }),

  // GL.iNet router docs (firmware 4.x) - MkDocs Material, scoped
  // sitemap (~216 pages).
  new DocSource({
    name: "glinet",
    type: "http",
    url: "https://docs.gl-inet.com/router/en/4/",
    format: "html",
    discovery: "sitemap",
    discoveryUrl: "https://docs.gl-inet.com/router/en/4/sitemap.xml",
    urlPattern: "^https://docs\\.gl-inet\\.com/router/en/4/",
  }),

  // ─── Firewall / netfilter ───────────────────────────────────────

  // nftables wiki - MediaWiki, small (~94 ns0 pages verified via API).
  new DocSource({
    name: "nftables",
    type: "http",
    url: "https://wiki.nftables.org/wiki-nftables/index.php/",
    format: "html",
    discovery: "mediawiki",
    discoveryUrl: "https://wiki.nftables.org/wiki-nftables/api.php",
    urlPattern: "wiki\\.nftables\\.org/wiki-nftables/index\\.php/",
    urlExclude: "(Special:|Talk:|User:|File:|Template:|Category:|Help:|MediaWiki:)",
    pageConcurrency: 2, // 15-wide burst trips connection failures on this old Apache
  }),

  // iptables / netfilter documentation - the canonical 2002-era
  // DocBook HOWTOs on netfilter.org. Frozen upstream, chunked HTML
  // (index page links NAME-N.html section pages), directory listing
  // forbidden, no sitemap: an explicit urls list is the durable option.
  new DocSource({
    name: "iptables",
    type: "http",
    url: "https://www.netfilter.org/documentation/",
    format: "html",
    urls: [
      "https://www.netfilter.org/documentation/FAQ/netfilter-faq.html",
      "https://www.netfilter.org/documentation/FAQ/netfilter-faq-1.html",
      "https://www.netfilter.org/documentation/FAQ/netfilter-faq-2.html",
      "https://www.netfilter.org/documentation/FAQ/netfilter-faq-3.html",
      "https://www.netfilter.org/documentation/FAQ/netfilter-faq-4.html",
      "https://www.netfilter.org/documentation/HOWTO/NAT-HOWTO.html",
      "https://www.netfilter.org/documentation/HOWTO/NAT-HOWTO-1.html",
      "https://www.netfilter.org/documentation/HOWTO/NAT-HOWTO-2.html",
      "https://www.netfilter.org/documentation/HOWTO/NAT-HOWTO-3.html",
      "https://www.netfilter.org/documentation/HOWTO/NAT-HOWTO-4.html",
      "https://www.netfilter.org/documentation/HOWTO/NAT-HOWTO-5.html",
      "https://www.netfilter.org/documentation/HOWTO/NAT-HOWTO-6.html",
      "https://www.netfilter.org/documentation/HOWTO/NAT-HOWTO-7.html",
      "https://www.netfilter.org/documentation/HOWTO/NAT-HOWTO-8.html",
      "https://www.netfilter.org/documentation/HOWTO/NAT-HOWTO-9.html",
      "https://www.netfilter.org/documentation/HOWTO/NAT-HOWTO-10.html",
      "https://www.netfilter.org/documentation/HOWTO/NAT-HOWTO-11.html",
      "https://www.netfilter.org/documentation/HOWTO/netfilter-double-nat-HOWTO.html",
      "https://www.netfilter.org/documentation/HOWTO/netfilter-double-nat-HOWTO-1.html",
      "https://www.netfilter.org/documentation/HOWTO/netfilter-double-nat-HOWTO-2.html",
      "https://www.netfilter.org/documentation/HOWTO/netfilter-double-nat-HOWTO-3.html",
      "https://www.netfilter.org/documentation/HOWTO/netfilter-double-nat-HOWTO-4.html",
      "https://www.netfilter.org/documentation/HOWTO/netfilter-double-nat-HOWTO-5.html",
      "https://www.netfilter.org/documentation/HOWTO/netfilter-double-nat-HOWTO-6.html",
      "https://www.netfilter.org/documentation/HOWTO/netfilter-double-nat-HOWTO-7.html",
      "https://www.netfilter.org/documentation/HOWTO/netfilter-extensions-HOWTO.html",
      "https://www.netfilter.org/documentation/HOWTO/netfilter-extensions-HOWTO-1.html",
      "https://www.netfilter.org/documentation/HOWTO/netfilter-extensions-HOWTO-2.html",
      "https://www.netfilter.org/documentation/HOWTO/netfilter-extensions-HOWTO-3.html",
      "https://www.netfilter.org/documentation/HOWTO/netfilter-extensions-HOWTO-4.html",
      "https://www.netfilter.org/documentation/HOWTO/netfilter-extensions-HOWTO-5.html",
      "https://www.netfilter.org/documentation/HOWTO/netfilter-extensions-HOWTO-6.html",
      "https://www.netfilter.org/documentation/HOWTO/netfilter-extensions-HOWTO-7.html",
      "https://www.netfilter.org/documentation/HOWTO/netfilter-extensions-HOWTO-8.html",
      "https://www.netfilter.org/documentation/HOWTO/netfilter-extensions-HOWTO-9.html",
      "https://www.netfilter.org/documentation/HOWTO/netfilter-hacking-HOWTO.html",
      "https://www.netfilter.org/documentation/HOWTO/netfilter-hacking-HOWTO-1.html",
      "https://www.netfilter.org/documentation/HOWTO/netfilter-hacking-HOWTO-2.html",
      "https://www.netfilter.org/documentation/HOWTO/netfilter-hacking-HOWTO-3.html",
      "https://www.netfilter.org/documentation/HOWTO/netfilter-hacking-HOWTO-4.html",
      "https://www.netfilter.org/documentation/HOWTO/netfilter-hacking-HOWTO-5.html",
      "https://www.netfilter.org/documentation/HOWTO/netfilter-hacking-HOWTO-6.html",
      "https://www.netfilter.org/documentation/HOWTO/netfilter-hacking-HOWTO-7.html",
      "https://www.netfilter.org/documentation/HOWTO/netfilter-hacking-HOWTO-8.html",
      "https://www.netfilter.org/documentation/HOWTO/netfilter-hacking-HOWTO-9.html",
      "https://www.netfilter.org/documentation/HOWTO/networking-concepts-HOWTO.html",
      "https://www.netfilter.org/documentation/HOWTO/networking-concepts-HOWTO-1.html",
      "https://www.netfilter.org/documentation/HOWTO/networking-concepts-HOWTO-2.html",
      "https://www.netfilter.org/documentation/HOWTO/networking-concepts-HOWTO-3.html",
      "https://www.netfilter.org/documentation/HOWTO/networking-concepts-HOWTO-4.html",
      "https://www.netfilter.org/documentation/HOWTO/networking-concepts-HOWTO-5.html",
      "https://www.netfilter.org/documentation/HOWTO/networking-concepts-HOWTO-6.html",
      "https://www.netfilter.org/documentation/HOWTO/networking-concepts-HOWTO-7.html",
      "https://www.netfilter.org/documentation/HOWTO/networking-concepts-HOWTO-8.html",
      "https://www.netfilter.org/documentation/HOWTO/networking-concepts-HOWTO-9.html",
      "https://www.netfilter.org/documentation/HOWTO/networking-concepts-HOWTO-10.html",
      "https://www.netfilter.org/documentation/HOWTO/networking-concepts-HOWTO-11.html",
      "https://www.netfilter.org/documentation/HOWTO/packet-filtering-HOWTO.html",
      "https://www.netfilter.org/documentation/HOWTO/packet-filtering-HOWTO-1.html",
      "https://www.netfilter.org/documentation/HOWTO/packet-filtering-HOWTO-2.html",
      "https://www.netfilter.org/documentation/HOWTO/packet-filtering-HOWTO-3.html",
      "https://www.netfilter.org/documentation/HOWTO/packet-filtering-HOWTO-4.html",
      "https://www.netfilter.org/documentation/HOWTO/packet-filtering-HOWTO-5.html",
      "https://www.netfilter.org/documentation/HOWTO/packet-filtering-HOWTO-6.html",
      "https://www.netfilter.org/documentation/HOWTO/packet-filtering-HOWTO-7.html",
      "https://www.netfilter.org/documentation/HOWTO/packet-filtering-HOWTO-8.html",
      "https://www.netfilter.org/documentation/HOWTO/packet-filtering-HOWTO-9.html",
      "https://www.netfilter.org/documentation/HOWTO/packet-filtering-HOWTO-10.html",
      "https://www.netfilter.org/documentation/HOWTO/packet-filtering-HOWTO-11.html",
    ],
  }),

  // ─── DNS servers ────────────────────────────────────────────────

  // NSD (NLnet Labs) — authoritative-only DNS server.
  // Sphinx-built docs; the published sitemap.xml only lists the root,
  // so we use TOC discovery against the index page instead.
  new DocSource({
    name: "nsd",
    type: "http",
    url: "https://nsd.docs.nlnetlabs.nl/en/latest/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://nsd.docs.nlnetlabs.nl/en/latest/index.html",
    urlPattern: "nsd\\.docs\\.nlnetlabs\\.nl/en/latest/",
    urlExclude: "(genindex|py-modindex|search)\\.html",
  }),

  // Knot DNS (CZ.NIC) — authoritative DNS server.
  // No sitemap on knot-dns.cz; Sphinx HTML is published under
  // /docs/latest/html/. TOC discovery against the index page.
  new DocSource({
    name: "knot-dns",
    type: "http",
    url: "https://www.knot-dns.cz/docs/latest/html/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://www.knot-dns.cz/docs/latest/html/index.html",
    urlPattern: "knot-dns\\.cz/docs/latest/html/",
    urlExclude: "(genindex|search)\\.html",
  }),

  // PowerDNS Authoritative — sitemap-based (~156 pages).
  new DocSource({
    name: "powerdns",
    type: "http",
    url: "https://doc.powerdns.com/authoritative/",
    format: "html",
    discovery: "sitemap",
    discoveryUrl: "https://doc.powerdns.com/authoritative/sitemap.xml",
  }),

  // BIND 9 (ISC) — Sphinx docs on readthedocs.
  // The sitemap lists every published version (v9.21.x, stable, latest),
  // so we use TOC discovery against /en/latest/ to stay on one version.
  new DocSource({
    name: "bind9",
    type: "http",
    url: "https://bind9.readthedocs.io/en/latest/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://bind9.readthedocs.io/en/latest/",
    urlPattern: "bind9\\.readthedocs\\.io/en/latest/",
    urlExclude: "(genindex|search|_static/|_sources/|#)",
  }),

  // Kea (ISC) - DHCPv4/DHCPv6/DDNS server. Sphinx docs on
  // readthedocs; same layout as bind9 (sitemap only lists version
  // roots), so TOC discovery against /en/latest/. requestTimeoutMs:
  // RTD honours Accept: text/markdown via Cloudflare's on-the-fly
  // conversion, which takes ~61s on the 1.7MB kea-messages.html -
  // double the 30s default or that one page deterministically fails.
  new DocSource({
    name: "kea",
    type: "http",
    url: "https://kea.readthedocs.io/en/latest/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://kea.readthedocs.io/en/latest/",
    urlPattern: "kea\\.readthedocs\\.io/en/latest/",
    urlExclude: "(genindex|search|_static/|_sources/|#)",
    requestTimeoutMs: 90_000,
  }),

  // Pi-hole docs - MkDocs markdown straight from the repo.
  new DocSource({
    name: "pihole",
    type: "git",
    url: "https://github.com/pi-hole/docs",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // AdGuard Home docs - the product docs are the AdGuard DNS knowledge
  // base (Docusaurus, server-rendered); filter the KB sitemap to the
  // adguard-home section.
  new DocSource({
    name: "adguard-home",
    type: "http",
    url: "https://adguard-dns.io/kb/adguard-home/",
    format: "html",
    discovery: "sitemap",
    discoveryUrl: "https://adguard-dns.io/kb/sitemap.xml",
    urlPattern: "^https://adguard-dns\\.io/kb/adguard-home/",
  }),

  // ─── miekg/dns (Go DNS library) ────────────────────────────────

  // v1 — the original Go DNS library on GitHub. Maintenance-only
  // upstream (fixes only, will eventually be archived) but still what
  // most existing Go DNS code imports. `format: "godoc"` walks .go
  // files and extracts package doc + exported decls via GoNormaliser.
  new DocSource({
    name: "miekg-dns",
    type: "git",
    url: "https://github.com/miekg/dns",
    format: "godoc",
  }),

  // v2 — the active rewrite on Codeberg. ~2x faster, package split
  // (rdata / dnsutil / dnstest / svcb / deleg / dnshttp / pkg/pool /
  // cmd/atomdns). Same godoc extraction — see GoNormaliser.
  new DocSource({
    name: "miekg-dns-v2",
    type: "git",
    url: "https://codeberg.org/miekg/dns",
    format: "godoc",
  }),

  // --- DNS providers (registrar + management APIs) --------------

  // llms-full.txt -- complete API reference as a single markdown file.
  // Porkbun publishes AI-friendly docs per the acceptmarkdown.com
  // spec -- preNormalised=true, no Turndown pass needed.
  new DocSource({
    name: "porkbun",
    type: "http",
    url: "https://porkbun.com/api/json/v3/documentation",
    format: "markdown",
    discovery: "llms-full",
    discoveryUrl: "https://porkbun.com/llms-full.txt",
  }),

  // OpenAPI -- GoDaddy Domains API v1. Covers DNS records,
  // nameserver management, domain registration/renewal, contacts,
  // transfers, and availability search.
  new DocSource({
    name: "godaddy",
    type: "http",
    url: "https://developer.godaddy.com/en/docs/",
    format: "openapi",
    discovery: "openapi",
    discoveryUrl: "https://developer.godaddy.com/openapi/domains-v1.json",
  }),

  // --- Nix -------------------------------------------------------

  // Git sparse — nix.dev community docs source (55 md files)
  new DocSource({
    name: "nix",
    type: "git",
    url: "https://github.com/NixOS/nix.dev",
    format: "markdown",
    paths: ["source"],
    rootPath: "source",
  }),

  // ─── React Native ──────────────────────────────────────────────

  // llms-full.txt — complete mobile framework docs (~2MB)
  new DocSource({
    name: "react-native",
    type: "http",
    url: "https://reactnative.dev/",
    format: "markdown",
    discovery: "llms-full",
    discoveryUrl: "https://reactnative.dev/llms-full.txt",
  }),

  // ─── Flutter ───────────────────────────────────────────────────

  // Git sparse — flutter.dev source (697 md files in sites/docs/src/content)
  new DocSource({
    name: "flutter",
    type: "git",
    url: "https://github.com/flutter/website",
    format: "markdown",
    paths: ["sites/docs/src/content"],
    rootPath: "sites/docs/src/content",
  }),

  // ─── Expo ──────────────────────────────────────────────────────

  // Git sparse — Next.js source for docs.expo.dev (1030 mdx files)
  new DocSource({
    name: "expo",
    type: "git",
    url: "https://github.com/expo/expo",
    format: "mdx",
    paths: ["docs/pages"],
    rootPath: "docs/pages",
  }),

  // ─── Tauri ─────────────────────────────────────────────────────

  // Git sparse — Astro Starlight source (496 mdx + 57 md files)
  new DocSource({
    name: "tauri",
    type: "git",
    url: "https://github.com/tauri-apps/tauri-docs",
    format: "mdx",
    paths: ["src/content/docs"],
    rootPath: "src/content/docs",
  }),

  // ─── htmx ──────────────────────────────────────────────────────

  // Git sparse — htmx site source (186 md files in www/)
  new DocSource({
    name: "htmx",
    type: "git",
    url: "https://github.com/bigskysoftware/htmx",
    format: "markdown",
    paths: ["www"],
    rootPath: "www",
  }),

  // ─── Jest ──────────────────────────────────────────────────────

  // Git sparse — jest docs source (37 md files; canonical content)
  new DocSource({
    name: "jest",
    type: "git",
    url: "https://github.com/jestjs/jest",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // ─── Cypress ───────────────────────────────────────────────────

  // Sitemap — E2E testing framework (comprehensive docs)
  // Git sparse — E2E testing framework. Site is Docusaurus, but the
  // source markdown lives in the docs/ tree of the docs repo.
  new DocSource({
    name: "cypress",
    type: "git",
    url: "https://github.com/cypress-io/cypress-documentation",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // ─── Wails ─────────────────────────────────────────────────────

  // Git sparse — Go+Web desktop apps (sitemap 403 from CDN; Docusaurus MDX)
  new DocSource({
    name: "wails",
    type: "git",
    url: "https://github.com/wailsapp/wails",
    format: "mdx",
    paths: ["website/docs"],
    rootPath: "website/docs",
  }),

  // ─── Prisma ────────────────────────────────────────────────────

  // llms.txt — TypeScript ORM (Postgres, MySQL, SQLite, MongoDB, ~300+ entries)
  new DocSource({
    name: "prisma",
    type: "http",
    url: "https://www.prisma.io/docs/",
    format: "html",
    discovery: "llms-txt",
    discoveryUrl: "https://www.prisma.io/docs/llms.txt",
  }),

  // ─── SST ───────────────────────────────────────────────────────

  // Git sparse — Astro source for sst.dev (97 mdx files in www/)
  new DocSource({
    name: "sst",
    type: "git",
    url: "https://github.com/sst/sst",
    format: "mdx",
    paths: ["www"],
    rootPath: "www",
  }),

  // ─── Valkey ──────────────────────────────────────────────────────

  // Git repo — Redis fork docs (topics + command reference)
  new DocSource({
    name: "valkey",
    type: "git",
    url: "https://github.com/valkey-io/valkey-doc",
    format: "markdown",
    paths: ["topics", "commands"],
  }),

  // ─── Bitwarden ─────────────────────────────────────────────────

  // Sitemap — user-facing help docs (~350 pages, each serves .md variant)
  new DocSource({
    name: "bitwarden",
    type: "http",
    url: "https://bitwarden.com/help/",
    format: "markdown",
    discovery: "llms-full",
    discoveryUrl: "https://bitwarden.com/help/llms-full.txt",
  }),

  // ─── Vaultwarden ───────────────────────────────────────────────

  // GitHub wiki — self-hosted Bitwarden-compatible server (65 pages)
  new DocSource({
    name: "vaultwarden",
    type: "git",
    url: "https://github.com/dani-garcia/vaultwarden.wiki",
    format: "markdown",
  }),

  // ─── rbw ─────────────────────────────────────────────────────────

  // Unofficial Bitwarden CLI in Rust. The README is the complete manual
  // (config, agent, pinentry, rbw-* helpers); docs.rs/crate/rbw renders
  // the same README and the crate is a binary, so there is no API
  // surface worth adding beyond it.
  new DocSource({
    name: "rbw",
    type: "git",
    url: "https://github.com/doy/rbw",
    format: "markdown",
  }),

  // ─── curl ────────────────────────────────────────────────────────

  // "Everything curl" — comprehensive book covering CLI, libcurl, HTTP, TLS, proxies (~170 files)
  new DocSource({
    name: "curl",
    type: "git",
    url: "https://github.com/bagder/everything-curl",
    format: "markdown",
  }),

  // ─── ripgrep ───────────────────────────────────────────────────

  // GUIDE.md + FAQ.md — complete user guide and FAQ (~100KB total)
  new DocSource({
    name: "ripgrep",
    type: "git",
    url: "https://github.com/BurntSushi/ripgrep",
    format: "markdown",
  }),

  // ─── HTTPie ────────────────────────────────────────────────────

  // CLI docs from the httpie/cli repo (canonical single-file reference)
  new DocSource({
    name: "httpie",
    type: "git",
    url: "https://github.com/httpie/cli",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // ─── jq ─────────────────────────────────────────────────────────

  // Single-page manual from jqlang.org - the canonical jq reference.
  // The manual is one large HTML page; `none` discovery with a direct
  // URL list fetches it as a single file.
  new DocSource({
    name: "jq",
    type: "http",
    url: "https://jqlang.org/manual/",
    format: "html",
    discovery: "none",
    urls: ["https://jqlang.org/manual/"],
    description: "jq manual - the definitive jq reference",
  }),

  // ─── yq ─────────────────────────────────────────────────────────

  // GitBook docs with llms.txt - each page available as .md directly.
  // Exclude v3.x (legacy version series).
  new DocSource({
    name: "yq",
    type: "http",
    url: "https://mikefarah.gitbook.io/yq/",
    format: "markdown",
    discovery: "llms-txt",
    discoveryUrl: "https://mikefarah.gitbook.io/yq/llms.txt",
    urlExclude: "v3\\.x/",
    description: "yq - YAML/JSON/XML processor with jq-like syntax",
  }),

  // ─── fd ─────────────────────────────────────────────────────────

  // README.md is the canonical fd documentation (~600 lines). No paths
  // filter - picks up README + CHANGELOG + CONTRIBUTING.
  new DocSource({
    name: "fd",
    type: "git",
    url: "https://github.com/sharkdp/fd",
    format: "markdown",
  }),

  // ─── Miller ─────────────────────────────────────────────────────

  // Compiled markdown docs from the miller repo (docs/src/*.md).
  // The .md.in source templates coexist but are skipped by the
  // markdown format filter.
  new DocSource({
    name: "miller",
    type: "git",
    url: "https://github.com/johnkerl/miller",
    format: "markdown",
    paths: ["docs/src"],
    rootPath: "docs/src",
    description: "Miller (mlr) - CLI data processing for CSV/TSV/JSON",
  }),

  // ─── GraphQL ───────────────────────────────────────────────────

  // Official spec — 12 markdown files covering language, type system, execution, etc.
  new DocSource({
    name: "graphql-spec",
    type: "git",
    url: "https://github.com/graphql/graphql-spec",
    format: "markdown",
    paths: ["spec"],
    rootPath: "spec",
  }),

  // Website docs - learn guides, FAQ, graphql-js reference, blog (MDX)
  new DocSource({
    name: "graphql",
    type: "git",
    url: "https://github.com/graphql/graphql.github.io",
    format: "mdx",
    paths: ["src/content"],
    rootPath: "src/content",
  }),

  // ─── Multigres ──────────────────────────────────────────────────

  // Git sparse — Vitess-for-Postgres docs (25 md files in main repo)
  new DocSource({
    name: "multigres",
    type: "git",
    url: "https://github.com/multigres/multigres",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // Git repo — developer docs (architecture, HA decision log, query serving internals)
  new DocSource({
    name: "multigres-dev",
    type: "git",
    url: "https://github.com/multigres/multigres",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // ─── Excalidraw ─────────────────────────────────────────────────

  // MDX dev docs from the excalidraw monorepo (Docusaurus, 36 files)
  new DocSource({
    name: "excalidraw",
    type: "git",
    url: "https://github.com/excalidraw/excalidraw",
    format: "mdx",
    paths: ["dev-docs/docs"],
    rootPath: "dev-docs/docs",
  }),

  // ─── PostgreSQL Wiki ────────────────────────────────────────────

  // MediaWiki API enumeration — all 1,177 main-namespace articles
  new DocSource({
    name: "postgres-wiki",
    type: "http",
    url: "https://wiki.postgresql.org/wiki/",
    format: "html",
    discovery: "mediawiki",
    discoveryUrl: "https://wiki.postgresql.org/api.php",
    urlPattern: "wiki\\.postgresql\\.org/wiki/",
    urlExclude: "(Special:|Talk:|User:|File:|Template:|Category:|Help:|MediaWiki:)",
  }),

  // ─── pgvector ──────────────────────────────────────────────────

  // Vector similarity search for Postgres (README + CHANGELOG)
  new DocSource({
    name: "pgvector",
    type: "git",
    url: "https://github.com/pgvector/pgvector",
    format: "markdown",
  }),

  // ─── PostGIS ───────────────────────────────────────────────────

  // TOC-based — spatial database reference manual (~600 function pages)
  new DocSource({
    name: "postgis",
    type: "http",
    url: "https://postgis.net/docs/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://postgis.net/docs/",
    urlPattern: "postgis\\.net/docs/",
    urlExclude: "(postgis\\.net/docs/$|#)",
  }),

  // ─── PgBouncer ─────────────────────────────────────────────────

  // Connection pooler docs from the pgbouncer.github.io site
  new DocSource({
    name: "pgbouncer",
    type: "git",
    url: "https://github.com/pgbouncer/pgbouncer.github.io",
    format: "markdown",
  }),

  // ─── TimescaleDB ───────────────────────────────────────────────

  // llms-full.txt — time-series database for Postgres (~4.6MB, rebranded to TigerData)
  new DocSource({
    name: "timescaledb",
    type: "http",
    url: "https://www.tigerdata.com/docs/",
    format: "markdown",
    discovery: "llms-full",
    discoveryUrl: "https://www.tigerdata.com/docs/llms-full.txt",
  }),

  // ─── pg_cron ───────────────────────────────────────────────────

  // Job scheduler for Postgres (README + CHANGELOG)
  new DocSource({
    name: "pg-cron",
    type: "git",
    url: "https://github.com/citusdata/pg_cron",
    format: "markdown",
  }),

  // ─── pgrx ──────────────────────────────────────────────────────

  // Rust framework for Postgres extensions (mdbook + articles)
  new DocSource({
    name: "pgrx",
    type: "git",
    url: "https://github.com/pgcentralfoundation/pgrx",
    format: "markdown",
    paths: ["docs/src", "articles"],
  }),

  // ─── Citus ─────────────────────────────────────────────────────

  // Distributed Postgres extension (README)
  new DocSource({
    name: "citus",
    type: "git",
    url: "https://github.com/citusdata/citus",
    format: "markdown",
  }),

  // ─── Neon ──────────────────────────────────────────────────────

  // llms-full.txt — serverless Postgres platform (~5MB)
  new DocSource({
    name: "neon",
    type: "http",
    url: "https://neon.com/docs/",
    format: "markdown",
    discovery: "llms-full",
    discoveryUrl: "https://neon.com/docs/llms-full.txt",
  }),

  // ─── Electric SQL ──────────────────────────────────────────────

  // Git sparse — Postgres sync engine (47 md files in website/docs)
  new DocSource({
    name: "electric",
    type: "git",
    url: "https://github.com/electric-sql/electric",
    format: "markdown",
    paths: ["website/docs"],
    rootPath: "website/docs",
  }),

  // ─── ParadeDB ──────────────────────────────────────────────────

  // llms-full.txt — Postgres for search and analytics (~450KB)
  new DocSource({
    name: "paradedb",
    type: "http",
    // Public pages live under www.paradedb.com/docs/ (the Source: lines).
    url: "https://www.paradedb.com/docs/",
    format: "markdown",
    discovery: "llms-full",
    discoveryUrl: "https://www.paradedb.com/docs/llms-full.txt",
  }),

  // ─── CockroachDB ──────────────────────────────────────────────

  // Sitemap — distributed SQL database (filter to stable docs)
  // Git sparse — distributed SQL database. Live site advisory pages
  // are JS-rendered; the docs repo's src/current/ holds Jekyll source.
  // We pull just the current major (v26.2), cloud docs, and advisories
  // to avoid grabbing 1.4 GB of historical version directories.
  new DocSource({
    name: "cockroachdb",
    type: "git",
    url: "https://github.com/cockroachdb/docs",
    format: "markdown",
    paths: ["src/current/v26.2", "src/current/cockroachcloud", "src/current/advisories", "src/current/molt", "src/current/releases"],
    rootPath: "src/current",
  }),

  // ─── YugabyteDB ───────────────────────────────────────────────

  // Sitemap — distributed Postgres-compatible database (filter to stable, skip partials)
  // Git sparse — distributed Postgres-compatible. Site is Hugo over
  // a heavy theme; canonical Markdown is content/latest/ in the docs
  // repo. (No /stable/ in the source tree; latest = current.)
  new DocSource({
    name: "yugabytedb",
    type: "git",
    url: "https://github.com/yugabyte/docs",
    format: "markdown",
    paths: ["content/latest"],
    rootPath: "content/latest",
  }),

  // ─── Supavisor ─────────────────────────────────────────────────

  // Postgres connection pooler by Supabase (mkdocs)
  new DocSource({
    name: "supavisor",
    type: "git",
    url: "https://github.com/supabase/supavisor",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // ─── pg_graphql ────────────────────────────────────────────────

  // GraphQL for Postgres by Supabase (mkdocs, ~120KB)
  new DocSource({
    name: "pg-graphql",
    type: "git",
    url: "https://github.com/supabase/pg_graphql",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // ─── pg_net ────────────────────────────────────────────────────

  // Async HTTP client for Postgres by Supabase (README + CONTRIBUTING).
  // Upstream removed the docs/ dir; root markdown is now the source.
  new DocSource({
    name: "pg-net",
    type: "git",
    url: "https://github.com/supabase/pg_net",
    format: "markdown",
  }),

  // ─── index_advisor ─────────────────────────────────────────────

  // Postgres index recommendation extension by Supabase
  new DocSource({
    name: "index-advisor",
    type: "git",
    url: "https://github.com/supabase/index_advisor",
    format: "markdown",
  }),

  // ─── supabase-grafana ──────────────────────────────────────────

  // Grafana dashboards for Supabase Postgres (metrics reference ~110KB)
  new DocSource({
    name: "supabase-grafana",
    type: "git",
    url: "https://github.com/supabase/supabase-grafana",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // ─── Supabase advisors (splinter) ─────────────────────────────────────────────────

  // Database-advisor lint catalogue behind the dashboard's Security and
  // Performance advisors and `supabase db lint` (one doc per lint,
  // 0001_unindexed_foreign_keys ... 0030_autovacuum_disabled).
  new DocSource({
    name: "splinter",
    type: "git",
    url: "https://github.com/supabase/splinter",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // ─── supabase/postgres ───────────────────────────────────────────────────────────

  // How Supabase builds its Postgres image: Nix flake layout, adding
  // extensions, pg_upgrade tests, binary cache (nix/docs, ~30 pages).
  // realtime/storage/edge-runtime/auth repos are not mirrored: their user
  // docs live in the main supabase source; the repos hold only READMEs.
  new DocSource({
    name: "supabase-postgres",
    type: "git",
    url: "https://github.com/supabase/postgres",
    format: "markdown",
    paths: ["nix/docs"],
    rootPath: "nix/docs",
  }),

  // ─── OrioleDB ────────────────────────────────────────────────────────────────────

  // Cloud-native storage engine for Postgres (Supabase), mdx docs.
  new DocSource({
    name: "orioledb",
    type: "git",
    url: "https://github.com/orioledb/orioledb",
    format: "markdown",
    paths: ["doc"],
    rootPath: "doc",
  }),

  // ─── pgmq ────────────────────────────────────────────────────────────────────────

  // Lightweight message queue as a Postgres extension (Supabase Queues).
  new DocSource({
    name: "pgmq",
    type: "git",
    url: "https://github.com/pgmq/pgmq",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // ─── Modern SQL ────────────────────────────────────────────────

  // Sitemap — SQL standard features reference (421 pages)
  new DocSource({
    name: "modern-sql",
    type: "http",
    url: "https://modern-sql.com/",
    format: "html",
    discovery: "sitemap",
    discoveryUrl: "https://modern-sql.com/sitemap.xml",
  }),

  // ─── Use The Index, Luke ───────────────────────────────────────

  // Sitemap — SQL indexing and performance tutorial (filter to English)
  new DocSource({
    name: "use-the-index-luke",
    type: "http",
    url: "https://use-the-index-luke.com/",
    format: "html",
    discovery: "sitemap",
    discoveryUrl: "https://use-the-index-luke.com/sitemap.xml",
    urlExclude: "use-the-index-luke\\.com/(de|fr|ja|es)/",
  }),

  // ─── Patroni ───────────────────────────────────────────────────

  // TOC-based — Postgres HA template (RTD sitemap only has version roots)
  new DocSource({
    name: "patroni",
    type: "http",
    url: "https://patroni.github.io/latest/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://patroni.github.io/latest/",
    urlPattern: "patroni\\.github\\.io/latest/",
  }),

  // ─── pgpool ────────────────────────────────────────────────────

  // TOC-based — Postgres connection pooler + HA (Sphinx docs)
  new DocSource({
    name: "pgpool",
    type: "http",
    url: "https://www.pgpool.net/docs/latest/en/html/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://www.pgpool.net/docs/latest/en/html/index.html",
    urlPattern: "pgpool\\.net/docs/latest/en/html/",
  }),

  // ─── SQL Style Guide ───────────────────────────────────────────

  // SQL formatting conventions (single canonical markdown file)
  new DocSource({
    name: "sqlstyle",
    type: "git",
    url: "https://github.com/treffynnon/sqlstyle.guide",
    format: "markdown",
  }),

  // ─── SearXNG ───────────────────────────────────────────────────

  // TOC-based — Sphinx-rendered HTML site for the metasearch engine.
  // Repo docs/ is .rst (no native RST normaliser); HTML site is canonical.
  new DocSource({
    name: "searxng",
    type: "http",
    url: "https://docs.searxng.org/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://docs.searxng.org/",
    urlPattern: "docs\\.searxng\\.org/",
    urlExclude: "(_static/|_sources/|genindex|search\\.html|#)",
  }),

  // ─── ProjectDiscovery ──────────────────────────────────────────

  // Mintlify MDX source — nuclei, subfinder, httpx, katana, naabu, etc.
  new DocSource({
    name: "projectdiscovery",
    type: "git",
    url: "https://github.com/projectdiscovery/docs",
    format: "mdx",
    paths: [
      "tools",
      "opensource",
      "cloud",
      "help",
      "quickstart",
      "templates",
      "api-reference",
      "_snippets",
    ],
  }),

  // ─── OWASP Amass ───────────────────────────────────────────────

  // Wiki repo — asset discovery and attack surface mapping
  new DocSource({
    name: "amass",
    type: "git",
    url: "https://github.com/owasp-amass/amass.wiki",
    format: "markdown",
  }),

  // ─── SpiderFoot ────────────────────────────────────────────────

  // Wiki repo — OSINT automation framework (docs/ is .rst, wiki is markdown)
  new DocSource({
    name: "spiderfoot",
    type: "git",
    url: "https://github.com/smicallef/spiderfoot.wiki",
    format: "markdown",
  }),

  // ─── theHarvester ──────────────────────────────────────────────

  // Whole repo — email/subdomain/name harvester (README + small md count)
  new DocSource({
    name: "theharvester",
    type: "git",
    url: "https://github.com/laramies/theHarvester",
    format: "markdown",
  }),

  // ─── recon-ng ──────────────────────────────────────────────────

  // Wiki repo — modular reconnaissance framework
  new DocSource({
    name: "recon-ng",
    type: "git",
    url: "https://github.com/lanmaster53/recon-ng.wiki",
    format: "markdown",
  }),

  // ─── Sherlock ──────────────────────────────────────────────────

  // Whole repo — username hunter (README + minimal docs/ tree)
  new DocSource({
    name: "sherlock",
    type: "git",
    url: "https://github.com/sherlock-project/sherlock",
    format: "markdown",
  }),

  // ─── Maigret ───────────────────────────────────────────────────

  // TOC-based — ReadTheDocs sitemap only lists version roots; the
  // index page itself links to all sub-pages (Sphinx Furo theme).
  new DocSource({
    name: "maigret",
    type: "http",
    url: "https://maigret.readthedocs.io/en/latest/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://maigret.readthedocs.io/en/latest/",
    urlPattern: "maigret\\.readthedocs\\.io/en/latest/",
    urlExclude: "(_static/|_sources/|genindex|search\\.html|#)",
  }),

  // ─── BBOT ──────────────────────────────────────────────────────

  // Git sparse — recursive internet scanner (mkdocs markdown in docs/)
  new DocSource({
    name: "bbot",
    type: "git",
    url: "https://github.com/blacklanternsecurity/bbot",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // ─── ExifTool ──────────────────────────────────────────────────

  // Direct URLs — canonical reference pages for image metadata extraction
  // (exiftool.org has no sitemap; TagNames/ has hundreds of vendor pages,
  //  so we pick just the umbrella + most-used tag groups).
  new DocSource({
    name: "exiftool",
    type: "http",
    url: "https://exiftool.org/",
    format: "html",
    urls: [
      "https://exiftool.org/index.html",
      "https://exiftool.org/install.html",
      "https://exiftool.org/exiftool_pod.html",
      "https://exiftool.org/faq.html",
      "https://exiftool.org/geotag.html",
      "https://exiftool.org/filename.html",
      "https://exiftool.org/struct.html",
      "https://exiftool.org/htmldump.html",
      "https://exiftool.org/TagNames/index.html",
      "https://exiftool.org/TagNames/EXIF.html",
      "https://exiftool.org/TagNames/GPS.html",
      "https://exiftool.org/TagNames/IPTC.html",
      "https://exiftool.org/TagNames/XMP.html",
      "https://exiftool.org/TagNames/MakerNotes.html",
      "https://exiftool.org/TagNames/Composite.html",
      "https://exiftool.org/TagNames/Extra.html",
    ],
  }),

  // ─── YaCy ──────────────────────────────────────────────────────

  // Whole repo — distributed P2P search server (README + a handful of md)
  new DocSource({
    name: "yacy",
    type: "git",
    url: "https://github.com/yacy/yacy_search_server",
    format: "markdown",
  }),

  // ─── Unraid ────────────────────────────────────────────────────

  // Git sparse — Docusaurus 3 MDX source for docs.unraid.net (~300 files)
  new DocSource({
    name: "unraid",
    type: "git",
    url: "https://github.com/unraid/docs",
    format: "mdx",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // ─── Turing Pi ─────────────────────────────────────────────────

  // docs.turingpi.com is a ReadMe.io-hosted site with no backing git
  // repo. Its llms.txt and sitemap are BOTH incomplete (~30 of ~62
  // pages; the sitemap even carries a malformed RK1 URL with a missing
  // slash), so discovery scrapes the full sidebar nav rendered into
  // every docs page (toc). Every docs page serves clean markdown at a
  // `.md`-suffixed URL (Content-Type: text/markdown), so urlSuffix
  // appends ".md" and pages arrive preNormalised. RK1 pages are split
  // into their own source below via urlExclude.
  new DocSource({
    name: "turingpi",
    type: "http",
    url: "https://docs.turingpi.com",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://docs.turingpi.com/docs/turing-pi2-intro",
    urlPattern: "docs\\.turingpi\\.com/docs/",
    urlExclude: "turing-rk1",
    urlSuffix: ".md",
  }),

  // Turing RK1 compute module (RK3588) - the turing-rk1-* subset of
  // docs.turingpi.com (specs/I/O, flashing OS, NPU/RKNN).
  new DocSource({
    name: "turingpi-rk1",
    type: "http",
    url: "https://docs.turingpi.com",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://docs.turingpi.com/docs/turing-rk1-specs-and-io-ports",
    urlPattern: "docs\\.turingpi\\.com/docs/turing-rk1-",
    urlSuffix: ".md",
  }),

  // Help-center repo - the older GitHub-hosted docs/FAQ/guide articles
  // (V1 board docs, Kickstarter FAQ, Docker Swarm / k3s guides) that
  // predate the ReadMe.io site and aren't fully mirrored there.
  new DocSource({
    name: "turingpi-help-center",
    type: "git",
    url: "https://github.com/turing-machines/help-center",
    format: "markdown",
    paths: ["Docs", "FAQ", "Guides", "V1 Docs"],
  }),

  // Community NixOS flake for the Turing RK1 (u-boot + latest stable
  // kernel; build/flashing guide). Whole repo - the README is the doc.
  new DocSource({
    name: "nixos-turing-rk1",
    type: "git",
    url: "https://github.com/GiyoMoon/nixos-turing-rk1",
    format: "markdown",
  }),

  // ─── PiKVM ───────────────────────────────────────────────────────

  // Git sparse - mkdocs-material source of docs.pikvm.org (the PiKVM
  // Handbook, ~180 md files). Default branch is `master`. Underscore-
  // prefixed files are markdown-include fragments transcluded into
  // other pages at build time; kept so their content stays searchable.
  new DocSource({
    name: "pikvm",
    type: "git",
    url: "https://github.com/pikvm/pikvm",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // ─── Talos Linux ─────────────────────────────────────────────────

  // Git sparse - siderolabs/docs is the Mintlify content repo behind
  // talos.dev (the talos repo itself now carries only generated
  // reference). Content is versioned per directory; pinned to v1.14 -
  // bump the path when a new minor lands. rootPath strips the
  // public/talos/v1.14 prefix.
  new DocSource({
    name: "talos",
    type: "git",
    url: "https://github.com/siderolabs/docs",
    format: "mdx",
    paths: ["public/talos/v1.14"],
    rootPath: "public/talos/v1.14",
  }),

  // ─── CachyOS Wiki ──────────────────────────────────────────────

  // Git sparse — Astro Starlight MDX. Default branch is `next`; English
  // content lives in topic-specific dirs at root of src/content/docs
  // (language-code subdirs hold translations — excluded here).
  new DocSource({
    name: "cachyos",
    type: "git",
    url: "https://github.com/CachyOS/wiki",
    format: "mdx",
    paths: [
      "src/content/docs/cachyos_basic",
      "src/content/docs/configuration",
      "src/content/docs/features",
      "src/content/docs/installation",
      "src/content/docs/policy",
      "src/content/docs/support",
      "src/content/docs/virtualization",
    ],
    rootPath: "src/content/docs",
  }),

  // ─── Arch Wiki ─────────────────────────────────────────────────

  // Arch's own offline HTML dump of the wiki, the extra/arch-wiki-docs
  // package (~20 MB .pkg.tar.zst, rebuilt roughly monthly), downloaded from
  // an Arch mirror via the package page's /download/ redirect: zero load on
  // wiki.archlinux.org. Until 2026-11-05 this scraped ~2.2k pages from the
  // wiki itself, and after two full scrapes ~26h apart the wiki refused our
  // WAN IP at the TLS handshake.
  // The en/ tree holds ns0 pages plus Category:/Help:/ArchWiki: pages and
  // md5-named translated pages; urlExclude keeps ns0 English, as the scrape
  // did: a parens group with a URL-encoded byte (non-ASCII language names)
  // or a pure-ASCII language name. "Dell XPS 13 (9360)" survives.
  new DocSource({
    name: "archwiki",
    type: "http",
    url: "https://wiki.archlinux.org/title/",
    format: "html",
    discovery: "tarball",
    discoveryUrl: "https://archlinux.org/packages/extra/any/arch-wiki-docs/download/",
    // /download/ 302s to whichever mirror serves the current package file.
    expectRedirects: true,
    rootPath: "usr/share/doc/arch-wiki/html/en",
    publicUrl: (rel) =>
      `https://wiki.archlinux.org/title/${rel.replace(/\.html$/, "").split("/").map(encodeURIComponent).join("/")}`,
    urlExclude:
      "/title/(Category|Help|ArchWiki)%3A|/title/[0-9a-f]{32}$|\\([^)]*%|\\((Magyar|Polski|Italiano|Suomi|Bosanski|Bahasa_Indonesia|Svenska|Dansk|Nederlands|Hrvatski|Qhichwa|Esperanto)",
  }),

  // --- NixOS Wiki -------------------------------------------------

  // MediaWiki - the official NixOS wiki (wiki.nixos.org). ~461 articles
  // in the main namespace, covering ZFS, GPU passthrough, virt, and
  // other community-maintained NixOS HOWTOs the manual doesn't cover.
  new DocSource({
    name: "nixos-wiki",
    type: "http",
    url: "https://wiki.nixos.org/wiki/",
    format: "html",
    discovery: "mediawiki",
    discoveryUrl: "https://wiki.nixos.org/w/api.php",
    urlPattern: "^https://wiki\\.nixos\\.org/wiki/",
  }),

  // --- NixOS Manual ------------------------------------------------

  // Git sparse - the NixOS manual in nixpkgs (CommonMark, ~140 files,
  // self-contained: all {=include=} refs stay inside nixos/doc/manual).
  // The NixOS options reference is build-generated (@NIXOS_OPTIONS_JSON@)
  // and absent from git, so the mirror lacks it (options search lives at
  // search.nixos.org). The Nix package-manager manual redirects to
  // nix.dev, which the `nix` source already covers.
  new DocSource({
    name: "nixos",
    type: "git",
    url: "https://github.com/NixOS/nixpkgs",
    format: "markdown",
    paths: ["nixos/doc/manual"],
    rootPath: "nixos/doc/manual",
    urlExclude: "(README|contributing-to-this-manual)\\.md$",
  }),

  // --- nixpkgs Manual ----------------------------------------------

  // Git sparse - the full nixpkgs manual (doc/ tree, ~205 CommonMark
  // files). Covers build-helpers, functions, hooks, languages-frameworks,
  // stdenv, packages, module-system, and more. Complements the `nixos`
  // source (which only covers nixos/doc/manual). Same repo, different
  // sparse-checkout path. {=include=} directives are left raw - the
  // referenced files are still present as separate pages.
  new DocSource({
    name: "nixpkgs",
    type: "git",
    url: "https://github.com/NixOS/nixpkgs",
    format: "markdown",
    paths: ["doc"],
    rootPath: "doc",
    urlExclude: "^README\\.md$",
  }),

  // --- Debian Administrator's Handbook -----------------------------

  // TOC - debian-handbook.info serves per-chapter HTML (source is
  // Publican DocBook XML on salsa.debian.org; no markdown form exists).
  // ~20 chapter pages; index.html is the TOC itself.
  new DocSource({
    name: "debian-handbook",
    type: "http",
    url: "https://debian-handbook.info/browse/stable/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://debian-handbook.info/browse/stable/",
    urlExclude: "index\\.html$",
  }),

  // ─── Debian Reference ──────────────────────────────────────────

  // TOC - per-chapter HTML under www.debian.org/doc/manuals/. Language
  // is baked into filenames (ch01.en.html); urlPattern keeps English.
  new DocSource({
    name: "debian-reference",
    type: "http",
    url: "https://www.debian.org/doc/manuals/debian-reference/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://www.debian.org/doc/manuals/debian-reference/",
    urlPattern: "\\.en\\.html$",
  }),

  // ─── Ubuntu Server ─────────────────────────────────────────────

  // Sitemap - Canonical's server docs moved to ubuntu.com/server/docs
  // (docs.ubuntu.com/server is 404, documentation.ubuntu.com 301s).
  // The doc-sitemap is a clean flat urlset (~250 pages); the source
  // repo is Sphinx .rst, so published HTML is the right target.
  new DocSource({
    name: "ubuntu-server",
    type: "http",
    url: "https://ubuntu.com/server/docs/",
    format: "html",
    discovery: "sitemap",
    discoveryUrl: "https://ubuntu.com/server/docs/doc-sitemap.xml",
    urlPattern: "^https://ubuntu\\.com/server/docs/",
  }),

  // ─── VyOS ──────────────────────────────────────────────────────

  // Sitemap - the root sitemap covers the 1.5 release stream
  // (/en/latest/ 301s to rolling dev docs; swap to
  // /en/rolling/sitemap.xml to track rolling instead). docs.vyos.io is
  // behind Cloudflare with Markdown for Agents enabled, so pages arrive
  // as pre-normalised markdown.
  new DocSource({
    name: "vyos",
    type: "http",
    url: "https://docs.vyos.io/en/1.5/",
    format: "html",
    discovery: "sitemap",
    discoveryUrl: "https://docs.vyos.io/sitemap.xml",
    urlPattern: "^https://docs\\.vyos\\.io/en/1\\.5/",
    urlExclude: "/(404|genindex|search)\\.html$",
  }),

  // ─── RHEL 9 (curated admin guides, Wayback Machine) ─────────────

  // docs.redhat.com 403s our WAN IP since 2026-11-07 (Akamai, any UA).
  // access.redhat.com redirects there; PDFs are also blocked. The
  // upstream GitLab source repo (redhat/centos-stream/docs/enterprise-docs)
  // uses a multi-file AsciiDoc + Antora build pipeline too custom for
  // our adoc converter. Solution: Wayback Machine raw captures, one
  // pinned snapshot per guide (2024-2025). waybackOriginal() in
  // HttpIngestor extracts the docs.redhat.com origin URL for each page.
  ...(() => {
    const rhel9WaybackUrls: Record<string, string[]> = {
      "rhel9-basic-system-settings": [
        "https://web.archive.org/web/20240621203022id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_basic_system_settings/managing-sudo-access_configuring-basic-system-settings",
        "https://web.archive.org/web/20240630225531id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_basic_system_settings/index",
        "https://web.archive.org/web/20240703211202id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_basic_system_settings/assembly_registering-the-system-and-managing-subscriptions_configuring-basic-system-settings",
        "https://web.archive.org/web/20240712184535id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_basic_system_settings/configuring-time-synchronization_configuring-basic-system-settings",
        "https://web.archive.org/web/20240712191029id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_basic_system_settings/managing-systemd_configuring-basic-system-settings",
        "https://web.archive.org/web/20240714171631id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_basic_system_settings/assembly_recovering-and-restoring-a-system_configuring-basic-system-settings",
        "https://web.archive.org/web/20240714174509id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_basic_system_settings/assembly_accessing-the-red-hat-support_configuring-basic-system-settings",
        "https://web.archive.org/web/20240716020711id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_basic_system_settings/assembly_changing-basic-environment-settings_configuring-basic-system-settings",
        "https://web.archive.org/web/20240716023604id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_basic_system_settings/assembly_configuring-and-managing-network-access_configuring-basic-system-settings",
        "https://web.archive.org/web/20240718091810id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_basic_system_settings/managing-file-system-permissions_configuring-basic-system-settings",
        "https://web.archive.org/web/20240719213353id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_basic_system_settings/intro-to-rhel-system-roles_configuring-basic-system-settings",
        "https://web.archive.org/web/20240721011229id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_basic_system_settings/managing-users-and-groups_configuring-basic-system-settings",
        "https://web.archive.org/web/20240721043751id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_basic_system_settings/assembly_configuring-system-security_configuring-basic-system-settings",
        "https://web.archive.org/web/20240722175913id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_basic_system_settings/assembly_using-secure-communications-between-two-systems-with-openssh_configuring-basic-system-settings",
        "https://web.archive.org/web/20240723024143id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_basic_system_settings/assembly_troubleshooting-problems-using-log-files_configuring-basic-system-settings",
        "https://web.archive.org/web/20240803043733id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_basic_system_settings/legal-notice",
        "https://web.archive.org/web/20250428183247id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_basic_system_settings/proc_providing-feedback-on-red-hat-documentation_configuring-basic-system-settings",
        "https://web.archive.org/web/20260228085656id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_basic_system_settings/providing-feedback-on-red-hat-documentation",
      ],
      "rhel9-dnf": [
        "https://web.archive.org/web/20240624230442id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_software_with_the_dnf_tool/assembly_configuring-yum_managing-software-with-the-dnf-tool",
        "https://web.archive.org/web/20240625025839id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_software_with_the_dnf_tool/assembly_managing-custom-software-repositories_managing-software-with-the-dnf-tool",
        "https://web.archive.org/web/20240628091601id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_software_with_the_dnf_tool/assembly_automating-software-updates-in-rhel-9_managing-software-with-the-dnf-tool",
        "https://web.archive.org/web/20240720211327id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_software_with_the_dnf_tool/con_software-management-tools-in-red-hat-enterprise-linux-9_managing-software-with-the-dnf-tool",
        "https://web.archive.org/web/20240721143846id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_software_with_the_dnf_tool/proc_providing-feedback-on-red-hat-documentation_managing-software-with-the-dnf-tool",
        "https://web.archive.org/web/20240803010036id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_software_with_the_dnf_tool/index",
        "https://web.archive.org/web/20240803030151id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_software_with_the_dnf_tool/assembly_handling-package-management-history_managing-software-with-the-dnf-tool",
        "https://web.archive.org/web/20240804111058id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_software_with_the_dnf_tool/assembly_updating-rhel-9-content_managing-software-with-the-dnf-tool",
        "https://web.archive.org/web/20240805054720id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_software_with_the_dnf_tool/assembly_yum-commands-list_managing-software-with-the-dnf-tool",
        "https://web.archive.org/web/20240808013456id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_software_with_the_dnf_tool/assembly_managing-versions-of-application-stream-content_managing-software-with-the-dnf-tool",
        "https://web.archive.org/web/20240810095221id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_software_with_the_dnf_tool/assembly_removing-rhel-9-content_managing-software-with-the-dnf-tool",
        "https://web.archive.org/web/20240810140031id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_software_with_the_dnf_tool/assembly_distribution-of-content-in-rhel-9_managing-software-with-the-dnf-tool",
        "https://web.archive.org/web/20240811153640id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_software_with_the_dnf_tool/assembly_searching-for-rhel-9-content_managing-software-with-the-dnf-tool",
        "https://web.archive.org/web/20240812232032id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_software_with_the_dnf_tool/assembly_installing-rhel-9-content_managing-software-with-the-dnf-tool",
        "https://web.archive.org/web/20240813114220id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_software_with_the_dnf_tool/legal-notice",
        "https://web.archive.org/web/20260227121344id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_software_with_the_dnf_tool/providing-feedback-on-red-hat-documentation",
      ],
      "rhel9-networking": [
        "https://web.archive.org/web/20240622000019id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/capturing-network-packets_configuring-and-managing-networking",
        "https://web.archive.org/web/20240623101123id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/assembly_setting-up-a-wireguard-vpn_configuring-and-managing-networking",
        "https://web.archive.org/web/20240625030552id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/configuring-static-routes_configuring-and-managing-networking",
        "https://web.archive.org/web/20240625054649id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/getting-started-with-ipvlan_configuring-and-managing-networking",
        "https://web.archive.org/web/20240625064850id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/configuring-networkmanager-dhcp-settings_configuring-and-managing-networking",
        "https://web.archive.org/web/20240625091455id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/proc_configuring-rhel-as-a-wpa2-or-wpa3-personal-access-point_configuring-and-managing-networking",
        "https://web.archive.org/web/20240625122237id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/automatically-configuring-network-interfaces-in-public-clouds-using-nm-cloud-setup_configuring-and-managing-networking",
        "https://web.archive.org/web/20240628093103id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/configuring-network-bonding_configuring-and-managing-networking",
        "https://web.archive.org/web/20240707010043id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/consistent-network-interface-device-naming_configuring-and-managing-networking",
        "https://web.archive.org/web/20240713110750id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/assembly_using-a-vxlan-to-create-a-virtual-layer-2-domain-for-vms_configuring-and-managing-networking",
        "https://web.archive.org/web/20240715022918id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/index",
        "https://web.archive.org/web/20240715104215id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/assembly_introduction-to-nmstate_configuring-and-managing-networking",
        "https://web.archive.org/web/20240715112427id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/introduction-to-networkmanager-debugging_configuring-and-managing-networking",
        "https://web.archive.org/web/20240715115539id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/assembly_networkmanager-connection-profiles-in-keyfile-format_configuring-and-managing-networking",
        "https://web.archive.org/web/20240715215645id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/configuring-the-order-of-dns-servers_configuring-and-managing-networking",
        "https://web.archive.org/web/20240716055711id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/assembly_using-lldp-to-debug-network-configuration-problems_configuring-and-managing-networking",
        "https://web.archive.org/web/20240716063025id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/configuring-802-3-link-settings_configuring-and-managing-networking",
        "https://web.archive.org/web/20240716063118id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/assembly_using-nmstate-autoconf-to-automatically-configure-the-network-state-using-lldp_configuring-and-managing-networking",
        "https://web.archive.org/web/20240716065840id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/using-networkmanager-to-disable-ipv6-for-a-specific-connection_configuring-and-managing-networking",
        "https://web.archive.org/web/20240716072432id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/creating-a-dummy-interface_configuring-and-managing-networking",
        "https://web.archive.org/web/20240716155604id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/configuring-an-ethernet-connection_configuring-and-managing-networking",
        "https://web.archive.org/web/20240717101915id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/linux-traffic-control_configuring-and-managing-networking",
        "https://web.archive.org/web/20240717174846id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/getting-started-with-tipc_configuring-and-managing-networking",
        "https://web.archive.org/web/20240717224219id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/configuring-vlan-tagging_configuring-and-managing-networking",
        "https://web.archive.org/web/20240717230513id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/configuring-ethtool-settings-in-networkmanager-connection-profiles_configuring-and-managing-networking",
        "https://web.archive.org/web/20240718043320id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/reusing-the-same-ip-address-on-different-interfaces_configuring-and-managing-networking",
        "https://web.archive.org/web/20240718105102id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/legal-notice",
        "https://web.archive.org/web/20240718113402id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/authenticating-a-rhel-client-to-the-network-using-the-802-1x-standard-with-a-certificate-stored-on-the-file-system_configuring-and-managing-networking",
        "https://web.archive.org/web/20240718115617id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/configuring-ip-tunnels_configuring-and-managing-networking",
        "https://web.archive.org/web/20240718205253id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/configuring-a-vpn-connection_configuring-and-managing-networking",
        "https://web.archive.org/web/20240718224151id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/assembly_changing-a-hostname_configuring-and-managing-networking",
        "https://web.archive.org/web/20240718225344id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/getting-started-with-dpdk_configuring-and-managing-networking",
        "https://web.archive.org/web/20240718233651id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/assembly_understanding-the-ebpf-features-in-rhel-9_configuring-and-managing-networking",
        "https://web.archive.org/web/20240718234700id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/configuring-policy-based-routing-to-define-alternative-routes_configuring-and-managing-networking",
        "https://web.archive.org/web/20240718234833id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/assembly_running-dhclient-exit-hooks-using-networkmanager-a-dispatcher-script_configuring-and-managing-networking",
        "https://web.archive.org/web/20240719000510id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/assembly_starting-a-service-within-an-isolated-vrf-network_configuring-and-managing-networking",
        "https://web.archive.org/web/20240719003536id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/manually-configuring-the-etc-resolv-conf-file_configuring-and-managing-networking",
        "https://web.archive.org/web/20240719004111id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/using-different-dns-servers-for-different-domains_configuring-and-managing-networking",
        "https://web.archive.org/web/20240719040440id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/assembly_configuring-network-devices-to-accept-traffic-from-all-mac-addresses_configuring-and-managing-networking",
        "https://web.archive.org/web/20240719204209id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/assembly_managing-wifi-connections_configuring-and-managing-networking",
        "https://web.archive.org/web/20240720031953id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/proc_mirroring-a-network-interface-by-using-nmcli_configuring-and-managing-networking",
        "https://web.archive.org/web/20240720043826id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/proc_providing-feedback-on-red-hat-documentation_configuring-and-managing-networking",
        "https://web.archive.org/web/20240720123456id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/configuring-networkmanager-to-ignore-certain-devices_configuring-and-managing-networking",
        "https://web.archive.org/web/20240720135249id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/systemd-network-targets-and-services_configuring-and-managing-networking",
        "https://web.archive.org/web/20240720140033id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/assembly_managing-the-mptcpd-service_configuring-and-managing-networking",
        "https://web.archive.org/web/20240721014352id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/network-tracing-using-the-bpf-compiler-collection_configuring-and-managing-networking",
        "https://web.archive.org/web/20240722213258id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/configuring-network-teaming_configuring-and-managing-networking",
        "https://web.archive.org/web/20240723145528id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/assembly_using-macsec-to-encrypt-layer-2-traffic-in-the-same-physical-network_configuring-and-managing-networking",
        "https://web.archive.org/web/20240723235737id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/managing-the-default-gateway-setting_configuring-and-managing-networking",
        "https://web.archive.org/web/20240807231505id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/getting-started-with-multipath-tcp_configuring-and-managing-networking",
        "https://web.archive.org/web/20241003110500id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/proc_configuring-the-loopback-interface-by-using-nmcli_configuring-and-managing-networking",
        "https://web.archive.org/web/20250622190512id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/configuring-an-ip-address-ping-target-to-ensure-active-network-connections_configuring-and-managing-networking",
        "https://web.archive.org/web/20251108012448id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/assembly_setting-up-an-802-1x-network-authentication-service-for-lan-clients-using-hostapd-with-freeradius-backend_configuring-and-managing-networking",
        "https://web.archive.org/web/20251117201047id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/setting-up-an-ipsec-vpn_configuring-and-managing-networking",
        "https://web.archive.org/web/20260226185222id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/providing-feedback-on-red-hat-documentation",
        "https://web.archive.org/web/20260413123629id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/configuring-a-persistent-qeth-device-on-ibm-z_configuring-and-managing-networking",
        "https://web.archive.org/web/20260515151130id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_networking/configuring-a-network-bridge_configuring-and-managing-networking",
      ],
      "rhel9-network-infrastructure-services": [
        "https://web.archive.org/web/20240724002513id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_networking_infrastructure_services/assembly_setting-up-an-unbound-dns-server_networking-infrastructure-services",
        "https://web.archive.org/web/20240726050936id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_networking_infrastructure_services/assembly_setting-up-and-configuring-a-bind-dns-server_networking-infrastructure-services",
        "https://web.archive.org/web/20240806054213id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_networking_infrastructure_services/index",
        "https://web.archive.org/web/20240807223243id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_networking_infrastructure_services/proc_providing-feedback-on-red-hat-documentation_networking-infrastructure-services",
        "https://web.archive.org/web/20240811034334id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_networking_infrastructure_services/legal-notice",
        "https://web.archive.org/web/20240812133832id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_networking_infrastructure_services/providing-dhcp-services_networking-infrastructure-services",
        "https://web.archive.org/web/20260228125255id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_networking_infrastructure_services/providing-feedback-on-red-hat-documentation",
      ],
      "rhel9-security-hardening": [
        "https://web.archive.org/web/20240701194425id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/security_hardening/scanning-the-system-for-configuration-compliance-and-vulnerabilities_security-hardening",
        "https://web.archive.org/web/20240705021652id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/security_hardening/index",
        "https://web.archive.org/web/20240804150623id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/security_hardening/assembly_ensuring-system-integrity-with-keylime_security-hardening",
        "https://web.archive.org/web/20240811114229id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/security_hardening/configuring-applications-to-use-cryptographic-hardware-through-pkcs-11_security-hardening",
        "https://web.archive.org/web/20240813185945id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/security_hardening/configuring-automated-unlocking-of-encrypted-volumes-using-policy-based-decryption_security-hardening",
        "https://web.archive.org/web/20240901191554id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/security_hardening/auditing-the-system_security-hardening",
        "https://web.archive.org/web/20240909030343id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/security_hardening/assembly_blocking-and-allowing-applications-using-fapolicyd_security-hardening",
        "https://web.archive.org/web/20240913142006id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/security_hardening/assembly_controlling-access-to-smart-cards-using-polkit_security-hardening",
        "https://web.archive.org/web/20240914052314id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/security_hardening/assembly_configuring-a-remote-logging-solution_security-hardening",
        "https://web.archive.org/web/20240917122735id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/security_hardening/assembly_using-the-logging-system-role_security-hardening",
        "https://web.archive.org/web/20240923024400id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/security_hardening/using-the-system-wide-cryptographic-policies_security-hardening",
        "https://web.archive.org/web/20240926132017id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/security_hardening/assembly_securing-rhel-during-installation-security-hardening",
        "https://web.archive.org/web/20240926135711id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/security_hardening/encrypting-block-devices-using-luks_security-hardening",
        "https://web.archive.org/web/20240926150502id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/security_hardening/switching-rhel-to-fips-mode_security-hardening",
        "https://web.archive.org/web/20240926152256id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/security_hardening/checking-integrity-with-aide_security-hardening",
        "https://web.archive.org/web/20240926160201id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/security_hardening/legal-notice",
        "https://web.archive.org/web/20240926201437id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/security_hardening/protecting-systems-against-intrusive-usb-devices_security-hardening",
        "https://web.archive.org/web/20240926235719id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/security_hardening/proc_providing-feedback-on-red-hat-documentation_security-hardening",
        "https://web.archive.org/web/20260303005210id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/security_hardening/providing-feedback-on-red-hat-documentation",
        "https://web.archive.org/web/20260413123507id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/security_hardening/verifying-rpm-packages-with-post-quantum-signatures_security-hardening",
      ],
      "rhel9-selinux": [
        "https://web.archive.org/web/20240713060242id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/using_selinux/creating-selinux-policies-for-containers_using-selinux",
        "https://web.archive.org/web/20240713173345id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/using_selinux/changing-selinux-states-and-modes_using-selinux",
        "https://web.archive.org/web/20240714024311id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/using_selinux/managing-confined-and-unconfined-users_using-selinux",
        "https://web.archive.org/web/20240715113058id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/using_selinux/troubleshooting-problems-related-to-selinux_using-selinux",
        "https://web.archive.org/web/20240723073358id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/using_selinux/getting-started-with-selinux_using-selinux",
        "https://web.archive.org/web/20240725073811id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/using_selinux/index",
        "https://web.archive.org/web/20240803062338id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/using_selinux/legal-notice",
        "https://web.archive.org/web/20240803230343id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/using_selinux/proc_providing-feedback-on-red-hat-documentation_using-selinux",
        "https://web.archive.org/web/20240804050551id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/using_selinux/configuring-selinux-for-applications-and-services-with-non-standard-configurations_using-selinux",
        "https://web.archive.org/web/20240806200458id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/using_selinux/using-multi-level-security-mls_using-selinux",
        "https://web.archive.org/web/20240808171907id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/using_selinux/deploying-the-same-selinux-configuration-on-multiple-systems_using-selinux",
        "https://web.archive.org/web/20240809100922id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/using_selinux/assembly_using-multi-category-security-mcs-for-data-confidentiality_using-selinux",
        "https://web.archive.org/web/20240813084004id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/using_selinux/writing-a-custom-selinux-policy_using-selinux",
        "https://web.archive.org/web/20250424074441id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/using_selinux/configuring-polyinstantiated-directories_using-selinux",
        "https://web.archive.org/web/20260413123644id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/using_selinux/providing-feedback-on-red-hat-documentation",
      ],
      "rhel9-firewalls": [
        "https://web.archive.org/web/20240725131326id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_firewalls_and_packet_filters/getting-started-with-nftables_firewall-packet-filters",
        "https://web.archive.org/web/20240805043914id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_firewalls_and_packet_filters/index",
        "https://web.archive.org/web/20240916091954id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_firewalls_and_packet_filters/legal-notice",
        "https://web.archive.org/web/20240918023811id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_firewalls_and_packet_filters/proc_providing-feedback-on-red-hat-documentation_firewall-packet-filters",
        "https://web.archive.org/web/20250108111411id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_firewalls_and_packet_filters/using-xdp-filter-for-high-performance-traffic-filtering-to-prevent-ddos-attacks_firewall-packet-filters",
        "https://web.archive.org/web/20251105051424id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_firewalls_and_packet_filters/using-and-configuring-firewalld_firewall-packet-filters",
        "https://web.archive.org/web/20260305140150id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_firewalls_and_packet_filters/providing-feedback-on-red-hat-documentation",
      ],
      "rhel9-storage": [
        "https://web.archive.org/web/20240621180741id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_storage_devices/overview-of-available-storage-options_managing-storage-devices",
        "https://web.archive.org/web/20240623060856id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_storage_devices/setting-up-stratis-file-systems",
        "https://web.archive.org/web/20240713104052id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_storage_devices/using-snapshots-on-stratis-file-systems",
        "https://web.archive.org/web/20240713111204id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_storage_devices/managing-local-storage-using-rhel-system-roles_managing-storage-devices",
        "https://web.archive.org/web/20240713182839id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_storage_devices/configuring-an-iscsi-target_managing-storage-devices",
        "https://web.archive.org/web/20240714080437id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_storage_devices/getting-started-with-swap_managing-storage-devices",
        "https://web.archive.org/web/20240714085310id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_storage_devices/managing-tape-devices_managing-storage-devices",
        "https://web.archive.org/web/20240715204212id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_storage_devices/getting-started-with-partitions_managing-storage-devices",
        "https://web.archive.org/web/20240716023447id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_storage_devices/legal-notice",
        "https://web.archive.org/web/20240716042744id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_storage_devices/persistent-naming-attributes_managing-storage-devices",
        "https://web.archive.org/web/20240716145746id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_storage_devices/managing-raid_managing-storage-devices",
        "https://web.archive.org/web/20240717103824id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_storage_devices/disk-partitions_managing-storage-devices",
        "https://web.archive.org/web/20240717164555id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_storage_devices/strategies-for-repartitioning-a-disk_managing-storage-devices",
        "https://web.archive.org/web/20240717164644id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_storage_devices/configuring-nvme-over-fabrics-using-nvme-rdma_managing-storage-devices",
        "https://web.archive.org/web/20240717165157id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_storage_devices/managing-system-upgrades-with-snapshots_managing-storage-devices",
        "https://web.archive.org/web/20240719161106id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_storage_devices/setting-up-a-remote-diskless-system_managing-storage-devices",
        "https://web.archive.org/web/20240720002642id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_storage_devices/using-fibre-channel-devices_managing-storage-devices",
        "https://web.archive.org/web/20240721012231id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_storage_devices/using-nvdimm-persistent-memory-storage_managing-storage-devices",
        "https://web.archive.org/web/20240722034458id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_storage_devices/enabling-multipathing-on-nvme-devices_managing-storage-devices",
        "https://web.archive.org/web/20240722045443id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_storage_devices/configuring-an-iscsi-initiator_managing-storage-devices",
        "https://web.archive.org/web/20240723015022id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_storage_devices/configuring-nvme-over-fabrics-using-nvme-tcp_managing-storage-devices",
        "https://web.archive.org/web/20240723025006id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_storage_devices/extending-a-stratis-volume-with-additional-block-devices",
        "https://web.archive.org/web/20240723033924id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_storage_devices/monitoring-stratis-file-systems",
        "https://web.archive.org/web/20240723150206id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_storage_devices/discarding-unused-blocks_managing-storage-devices",
        "https://web.archive.org/web/20240723153009id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_storage_devices/removing-stratis-file-systems",
        "https://web.archive.org/web/20240723155214id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_storage_devices/configuring-nvme-over-fabrics-using-nvme-fc_managing-storage-devices",
        "https://web.archive.org/web/20240725015041id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_storage_devices/index",
        "https://web.archive.org/web/20240725015051id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_storage_devices/proc_providing-feedback-on-red-hat-documentation_managing-storage-devices",
        "https://web.archive.org/web/20240725065003id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_storage_devices/removing-storage-devices_managing-storage-devices",
        "https://web.archive.org/web/20240725065446id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_storage_devices/configuring-fibre-channel-over-ethernet_managing-storage-devices",
        "https://web.archive.org/web/20240815213528id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_storage_devices/encrypting-block-devices-using-luks_managing-storage-devices#configuring-the-luks-passphrase-in-the-web-console_encrypting-block-devices-using-luks",
        "https://web.archive.org/web/20250305192556id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_storage_devices/overview-of-nvme-over-fabric-devices_managing-storage-devices",
        "https://web.archive.org/web/20250921043103id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_storage_devices/extending-a-stratis-pool-with-additional-block-devices",
        "https://web.archive.org/web/20260227074249id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_storage_devices/providing-feedback-on-red-hat-documentation",
      ],
      "rhel9-lvm": [
        "https://web.archive.org/web/20240620173225id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_logical_volumes/managing-lvm-physical-volumes_configuring-and-managing-logical-volumes",
        "https://web.archive.org/web/20240622101635id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_logical_volumes/proc_providing-feedback-on-red-hat-documentation_configuring-and-managing-logical-volumes",
        "https://web.archive.org/web/20240630225102id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_logical_volumes/configuring-raid-logical-volumes_configuring-and-managing-logical-volumes",
        "https://web.archive.org/web/20240714175140id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_logical_volumes/overview-of-logical-volume-management_configuring-and-managing-logical-volumes",
        "https://web.archive.org/web/20240714194056id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_logical_volumes/creating-and-managing-thin-provisioned-volumes_configuring-and-managing-logical-volumes",
        "https://web.archive.org/web/20240714233205id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_logical_volumes/managing-local-storage-using-rhel-system-roles_configuring-and-managing-logical-volumes",
        "https://web.archive.org/web/20240715181547id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_logical_volumes/managing-lvm-logical-volumes_configuring-and-managing-logical-volumes",
        "https://web.archive.org/web/20240716024923id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_logical_volumes/managing-lvm-volume-groups_configuring-and-managing-logical-volumes",
        "https://web.archive.org/web/20240716032822id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_logical_volumes/enabling-caching-to-improve-logical-volume-performance_configuring-and-managing-logical-volumes",
        "https://web.archive.org/web/20240716141047id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_logical_volumes/configuring-lvm-on-shared-storage_configuring-and-managing-logical-volumes",
        "https://web.archive.org/web/20240718215813id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_logical_volumes/troubleshooting-lvm_configuring-and-managing-logical-volumes",
        "https://web.archive.org/web/20240720122149id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_logical_volumes/assembly_lvm-activation-configuring-and-managing-logical-volumes",
        "https://web.archive.org/web/20240721041923id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_logical_volumes/customizing-the-lvm-report_configuring-and-managing-logical-volumes",
        "https://web.archive.org/web/20240722213625id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_logical_volumes/limiting-lvm-device-visibility-and-usage_configuring-and-managing-logical-volumes",
        "https://web.archive.org/web/20240723033858id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_logical_volumes/grouping-lvm-objects-with-tags_configuring-and-managing-logical-volumes",
        "https://web.archive.org/web/20240724084111id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_logical_volumes/snapshot-of-logical-volumes_configuring-and-managing-logical-volumes",
        "https://web.archive.org/web/20240724090649id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_logical_volumes/modifying-the-size-of-a-logical-volume_configuring-and-managing-logical-volumes",
        "https://web.archive.org/web/20240724092817id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_logical_volumes/assembly_controlling-lvm-allocation-configuring-and-managing-logical-volumes",
        "https://web.archive.org/web/20240724193957id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_logical_volumes/legal-notice",
        "https://web.archive.org/web/20240930182510id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_logical_volumes/index",
        "https://web.archive.org/web/20241104041504id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_logical_volumes/advanced-logical-volume-management_configuring-and-managing-logical-volumes",
        "https://web.archive.org/web/20250313194538id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_logical_volumes/managing-system-upgrades-with-snapshots_configuring-and-managing-logical-volumes",
        "https://web.archive.org/web/20251210063007id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_logical_volumes/basic-logical-volume-management_configuring-and-managing-logical-volumes",
        "https://web.archive.org/web/20260413123630id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/configuring_and_managing_logical_volumes/providing-feedback-on-red-hat-documentation",
      ],
      "rhel9-file-systems": [
        "https://web.archive.org/web/20240622023402id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_file_systems/backing-up-an-xfs-file-system_managing-file-systems",
        "https://web.archive.org/web/20240625065456id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_file_systems/configuring-xfs-error-behavior_managing-file-systems",
        "https://web.archive.org/web/20240627154046id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_file_systems/overview-of-available-file-systems_managing-file-systems",
        "https://web.archive.org/web/20240713125215id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_file_systems/using-sssd-component-from-idm-to-cache-the-autofs-map_managing-file-systems",
        "https://web.archive.org/web/20240713163831id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_file_systems/assembly_creating-an-xfs-file-system_managing-file-systems",
        "https://web.archive.org/web/20240713222408id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_file_systems/mounting-file-systems_managing-file-systems",
        "https://web.archive.org/web/20240714202207id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_file_systems/mounting-an-smb-share-on-red-hat-enterprise-linux_managing-file-systems",
        "https://web.archive.org/web/20240714210000id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_file_systems/limiting-storage-space-usage-on-ext4-with-quotas_managing-file-systems",
        "https://web.archive.org/web/20240715045546id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_file_systems/deploying-an-nfs-server_managing-file-systems",
        "https://web.archive.org/web/20240715105356id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_file_systems/managing-local-storage-using-rhel-system-roles_managing-file-systems",
        "https://web.archive.org/web/20240716042833id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_file_systems/restoring-an-xfs-file-system-from-backup_managing-file-systems",
        "https://web.archive.org/web/20240717104211id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_file_systems/getting-started-with-xfs_managing-file-systems",
        "https://web.archive.org/web/20240717185714id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_file_systems/extending-a-stratis-volume-with-additional-block-devices_managing-file-systems",
        "https://web.archive.org/web/20240718021048id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_file_systems/assembly_overview-of-persistent-naming-attributes_managing-file-systems",
        "https://web.archive.org/web/20240718173354id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_file_systems/assembly_persistently-mounting-file-systems_managing-file-systems",
        "https://web.archive.org/web/20240718181859id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_file_systems/monitoring-stratis-file-systems_managing-file-systems",
        "https://web.archive.org/web/20240719003957id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_file_systems/assembly_limiting-storage-space-usage-on-xfs-with-quotas_managing-file-systems",
        "https://web.archive.org/web/20240719055740id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_file_systems/using-snapshots-on-stratis-file-systems_managing-file-systems",
        "https://web.archive.org/web/20240719210754id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_file_systems/checking-and-repairing-a-file-system__managing-file-systems",
        "https://web.archive.org/web/20240719214519id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_file_systems/mounting-file-systems-on-demand_managing-file-systems",
        "https://web.archive.org/web/20240720003322id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_file_systems/strategies-for-repartitioning-a-disk_managing-file-systems",
        "https://web.archive.org/web/20240720003725id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_file_systems/getting-started-with-an-ext4-file-system_managing-file-systems",
        "https://web.archive.org/web/20240720003927id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_file_systems/sharing-a-mount-on-multiple-mount-points_managing-file-systems",
        "https://web.archive.org/web/20240723054210id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_file_systems/discarding-unused-blocks_managing-file-systems",
        "https://web.archive.org/web/20240723085734id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_file_systems/increasing-the-size-of-an-xfs-file-system_managing-file-systems",
        "https://web.archive.org/web/20240723215556id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_file_systems/removing-stratis-file-systems_managing-file-systems",
        "https://web.archive.org/web/20240725032832id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_file_systems/partition-operations-with-parted_managing-file-systems",
        "https://web.archive.org/web/20240812081232id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_file_systems/setting-read-only-permissions-for-the-root-file-system_managing-file-systems",
        "https://web.archive.org/web/20240909075018id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_file_systems/mounting-nfs-shares_managing-file-systems",
        "https://web.archive.org/web/20240926162940id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_file_systems/setting-up-stratis-file-systems_managing-file-systems",
        "https://web.archive.org/web/20240929111602id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_file_systems/index",
        "https://web.archive.org/web/20240930223102id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_file_systems/legal-notice",
        "https://web.archive.org/web/20240930224447id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_file_systems/managing-partitions-using-the-web-console_managing-file-systems",
        "https://web.archive.org/web/20241001052300id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_file_systems/proc_providing-feedback-on-red-hat-documentation_managing-file-systems",
        "https://web.archive.org/web/20250708093334id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_file_systems/extending-a-stratis-pool-with-additional-block-devices_managing-file-systems",
        "https://web.archive.org/web/20260226151517id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_file_systems/providing-feedback-on-red-hat-documentation",
      ],
      "rhel9-performance": [
        "https://web.archive.org/web/20240621091756id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/performance-analysis-of-xfs-with-pcp_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240621231003id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/cross-instrumentation-of-systemtap_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240622065138id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/proc_providing-feedback-on-red-hat-documentation_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240622091931id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/analyzing-system-performance-with-bpf-compiler_collection_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240624034036id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/tuning-the-network-performance_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240708062439id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/factors-affecting-i-o-and-file-system-performance_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240708063108id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/setting-the-disk-scheduler_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240713003959id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/counting-events-during-process-execution-with-perf-stat_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240713152930id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/tuning-scheduling-policy_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240713225541id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/assembly_using-cgroupfs-to-manually-manage-cgroups_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240714042300id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/getting-started-with-flamegraphs_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240714081755id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/getting-started-with-perf_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240714084350id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/profiling-memory-accesses-with-perf-mem_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240715052954id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/assembly_using-systemd-to-manage-resources-used-by-applications_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240715061915id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/monitoring-application-performance-with-perf_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240715063727id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/setting-up-graphical-representation-of-pcp-metrics_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240715115823id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/importance-of-power-management_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240715174907id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/getting-started-with-tuned_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240715181054id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/managing-power-consumption-with-powertop_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240715210218id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/configuring-an-operating-system-to-optimize-memory-access_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240716002705id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/setting-limits-for-applications_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240716031952id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/recording-and-analyzing-performance-profiles-with-perf_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240716124607id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/investigating-busy-cpus-with-perf_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240717104145id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/assembly_tuning-the-performance-of-a-samba-server_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240717154037id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/using-the-web-console-for-selecting-performance-profiles_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240717231200id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/optimizing-virtual-machine-performance-in-rhel_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240720125534id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/turning-tracepoints-on-and-off-without-stopping-or-restarting-perf_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240720130700id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/creating-custom-circular-buffers-to-collect-specific-data-with-perf_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240720135432id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/profiling-memory-allocation-with-numastat_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240720190544id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/monitoring-performance-with-performance-co-pilot_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240721032718id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/logging-performance-data-with-pmlogger_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240721192055id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/index",
        "https://web.archive.org/web/20240721193541id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/configuring-an-operating-system-to-optimize-cpu-utilization_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240722081627id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/profiling-cpu-usage-in-real-time-with-top_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240723003343id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/reviewing-a-system-using-tuna-interface_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240723085836id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/monitoring-performance-using-rhel-system-roles_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240723115932id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/setting-up-pcp_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240723124846id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/customizing-tuned-profiles_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240723181111id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/detecting-false-sharing_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240724022151id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/configuring-huge-pages_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240724132130id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/getting-started-with-systemtap_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20240805230529id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/creating-uprobes-with-perf_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20250116180303id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/monitoring-performance-by-using-the-metrics-rhel-system-role_monitoring-and-managing-system-status-and-performance",
        "https://web.archive.org/web/20250311200046id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/legal-notice",
        "https://web.archive.org/web/20250714212422id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/configuring-pmda-openmetrics",
        "https://web.archive.org/web/20250826120401id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/overview-of-performance-monitoring-options",
        "https://web.archive.org/web/20260306072050id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/monitoring_and_managing_system_status_and_performance/providing-feedback-on-red-hat-documentation",
      ],
      "rhel9-kernel": [
        "https://web.archive.org/web/20240625111444id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_monitoring_and_updating_the_kernel/firmware-assisted-dump-mechanisms_managing-monitoring-and-updating-the-kernel",
        "https://web.archive.org/web/20240713225622id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_monitoring_and_updating_the_kernel/getting-started-with-kernel-logging_managing-monitoring-and-updating-the-kernel",
        "https://web.archive.org/web/20240716085420id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_monitoring_and_updating_the_kernel/configuring-kernel-parameters-permanently-by-using-the-kernel-settings-rhel-system-role_managing-monitoring-and-updating-the-kernel",
        "https://web.archive.org/web/20240719122057id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_monitoring_and_updating_the_kernel/enhancing-security-with-the-kernel-integrity-subsystem_managing-monitoring-and-updating-the-kernel",
        "https://web.archive.org/web/20240719151559id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_monitoring_and_updating_the_kernel/assembly_using-cgroupfs-to-manually-manage-cgroups_managing-monitoring-and-updating-the-kernel",
        "https://web.archive.org/web/20240720215952id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_monitoring_and_updating_the_kernel/managing-kernel-modules_managing-monitoring-and-updating-the-kernel",
        "https://web.archive.org/web/20240724184745id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_monitoring_and_updating_the_kernel/analyzing-a-core-dump_managing-monitoring-and-updating-the-kernel",
        "https://web.archive.org/web/20240728083750id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_monitoring_and_updating_the_kernel/keeping-kernel-panic-parameters-disabled-in-virtualized-environments_managing-monitoring-and-updating-the-kernel",
        "https://web.archive.org/web/20240803071927id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_monitoring_and_updating_the_kernel/assembly_reinstalling-grub_managing-monitoring-and-updating-the-kernel",
        "https://web.archive.org/web/20240803135259id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_monitoring_and_updating_the_kernel/assembly_using-systemd-to-manage-resources-used-by-applications_managing-monitoring-and-updating-the-kernel",
        "https://web.archive.org/web/20240804103759id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_monitoring_and_updating_the_kernel/installing-kdump_managing-monitoring-and-updating-the-kernel",
        "https://web.archive.org/web/20240805030319id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_monitoring_and_updating_the_kernel/configuring-kernel-parameters-at-runtime_managing-monitoring-and-updating-the-kernel",
        "https://web.archive.org/web/20240805064627id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_monitoring_and_updating_the_kernel/adjusting-kernel-parameters-for-database-servers_managing-monitoring-and-updating-the-kernel",
        "https://web.archive.org/web/20240805214508id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_monitoring_and_updating_the_kernel/configuring-kdump-on-the-command-line_managing-monitoring-and-updating-the-kernel",
        "https://web.archive.org/web/20240806183236id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_monitoring_and_updating_the_kernel/setting-limits-for-applications_managing-monitoring-and-updating-the-kernel",
        "https://web.archive.org/web/20240807145039id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_monitoring_and_updating_the_kernel/configuring-kernel-command-line-parameters_managing-monitoring-and-updating-the-kernel",
        "https://web.archive.org/web/20240807151356id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_monitoring_and_updating_the_kernel/assembly_the-linux-kernel_managing-monitoring-and-updating-the-kernel",
        "https://web.archive.org/web/20240807164022id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_monitoring_and_updating_the_kernel/supported-kdump-configurations-and-targets_managing-monitoring-and-updating-the-kernel",
        "https://web.archive.org/web/20240810001430id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_monitoring_and_updating_the_kernel/signing-a-kernel-and-modules-for-secure-boot_managing-monitoring-and-updating-the-kernel",
        "https://web.archive.org/web/20240810020028id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_monitoring_and_updating_the_kernel/applying-patches-with-kernel-live-patching_managing-monitoring-and-updating-the-kernel",
        "https://web.archive.org/web/20240810103524id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_monitoring_and_updating_the_kernel/what-is-kernel-64k_managing-monitoring-and-updating-the-kernel",
        "https://web.archive.org/web/20240810161722id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_monitoring_and_updating_the_kernel/using-early-kdump-to-capture-boot-time-crashes_managing-monitoring-and-updating-the-kernel",
        "https://web.archive.org/web/20240810170345id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_monitoring_and_updating_the_kernel/analyzing-system-performance-with-bpf-compiler_collection_managing-monitoring-and-updating-the-kernel",
        "https://web.archive.org/web/20240812112244id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_monitoring_and_updating_the_kernel/updating-the-secure-boot-revocation-list_managing-monitoring-and-updating-the-kernel",
        "https://web.archive.org/web/20240920233030id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_monitoring_and_updating_the_kernel/configuring-kdump-in-the-web-console_managing-monitoring-and-updating-the-kernel",
        "https://web.archive.org/web/20240920233030id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_monitoring_and_updating_the_kernel/proc_providing-feedback-on-red-hat-documentation_managing-monitoring-and-updating-the-kernel",
        "https://web.archive.org/web/20241116171126id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_monitoring_and_updating_the_kernel/configuring-the-grub-2-boot-loader-by-using-rhel-system-roles_managing-monitoring-and-updating-the-kernel",
        "https://web.archive.org/web/20250807155853id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_monitoring_and_updating_the_kernel/extending-customizing-and-troubleshooting-kernel-integrity-subsystem_managing-monitoring-and-updating-the-kernel",
        "https://web.archive.org/web/20260218213720id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_monitoring_and_updating_the_kernel/assembly_managing-kernel-command-line-parameters-with-uki_managing-monitoring-and-updating-the-kernel",
      ],
      "rhel9-systemd": [
        "https://web.archive.org/web/20240917094052id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/using_systemd_unit_files_to_customize_and_optimize_your_system/assembly_working-with-systemd-unit-files_working-with-systemd",
        "https://web.archive.org/web/20240920165528id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/using_systemd_unit_files_to_customize_and_optimize_your_system/index",
        "https://web.archive.org/web/20241216223458id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/using_systemd_unit_files_to_customize_and_optimize_your_system/proc_providing-feedback-on-red-hat-documentation_working-with-systemd",
        "https://web.archive.org/web/20241217151634id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/using_systemd_unit_files_to_customize_and_optimize_your_system/optimizing-systemd-to-shorten-the-boot-time_working-with-systemd",
        "https://web.archive.org/web/20241217202009id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/using_systemd_unit_files_to_customize_and_optimize_your_system/legal-notice",
        "https://web.archive.org/web/20260309000229id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/using_systemd_unit_files_to_customize_and_optimize_your_system/providing-feedback-on-red-hat-documentation",
      ],
      "rhel9-containers": [
        "https://web.archive.org/web/20240626123230id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/building_running_and_managing_containers/assembly_porting-containers-to-systemd-using-podman_building-running-and-managing-containers",
        "https://web.archive.org/web/20240714193749id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/building_running_and_managing_containers/assembly_starting-with-containers_building-running-and-managing-containers",
        "https://web.archive.org/web/20240714211436id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/building_running_and_managing_containers/working-with-container-registries_building-running-and-managing-containers",
        "https://web.archive.org/web/20240714231019id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/building_running_and_managing_containers/assembly_using-podman-in-hpc-environment",
        "https://web.archive.org/web/20240715083842id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/building_running_and_managing_containers/managing-container-images-by-using-the-rhel-web-console_building-running-and-managing-containers",
        "https://web.archive.org/web/20240719082500id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/building_running_and_managing_containers/index",
        "https://web.archive.org/web/20240803005056id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/building_running_and_managing_containers/managing-containers-using-the-ansible-playbook_building-running-and-managing-containers",
        "https://web.archive.org/web/20240803010548id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/building_running_and_managing_containers/assembly_running-special-container-images",
        "https://web.archive.org/web/20240803010640id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/building_running_and_managing_containers/using-the-container-tools-api",
        "https://web.archive.org/web/20240803015300id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/building_running_and_managing_containers/assembly_creating-and-restoring-container-checkpoints",
        "https://web.archive.org/web/20240804013934id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/building_running_and_managing_containers/working-with-containers-using-buildah",
        "https://web.archive.org/web/20240804120539id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/building_running_and_managing_containers/proc_providing-feedback-on-red-hat-documentation_building-running-and-managing-containers",
        "https://web.archive.org/web/20240804213048id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/building_running_and_managing_containers/assembly_porting-containers-to-openshift-using-podman_building-running-and-managing-containers",
        "https://web.archive.org/web/20240805125637id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/building_running_and_managing_containers/assembly_building-container-images-with-buildah",
        "https://web.archive.org/web/20240805222333id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/building_running_and_managing_containers/assembly_monitoring-containers",
        "https://web.archive.org/web/20240807081513id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/building_running_and_managing_containers/assembly_managing-a-container-network_building-running-and-managing-containers",
        "https://web.archive.org/web/20240807091016id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/building_running_and_managing_containers/assembly_signing-container-images_building-running-and-managing-containers",
        "https://web.archive.org/web/20240807150107id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/building_running_and_managing_containers/selecting-a-container-runtime_building-running-and-managing-containers",
        "https://web.archive.org/web/20240808012308id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/building_running_and_managing_containers/assembly_working-with-container-images_building-running-and-managing-containers",
        "https://web.archive.org/web/20240808015910id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/building_running_and_managing_containers/legal-notice",
        "https://web.archive.org/web/20240809154121id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/building_running_and_managing_containers/assembly_setting-container-network-modes_building-running-and-managing-containers",
        "https://web.archive.org/web/20240809163558id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/building_running_and_managing_containers/assembly_types-of-container-images_building-running-and-managing-containers",
        "https://web.archive.org/web/20240810103934id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/building_running_and_managing_containers/assembly_working-with-pods_building-running-and-managing-containers",
        "https://web.archive.org/web/20240810104233id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/building_running_and_managing_containers/using-toolbx-for-development-and-troubleshooting",
        "https://web.archive.org/web/20240811024850id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/building_running_and_managing_containers/assembly_adding-software-to-a-ubi-container_building-running-and-managing-containers",
        "https://web.archive.org/web/20240811025128id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/building_running_and_managing_containers/assembly_running-skopeo-buildah-and-podman-in-a-container",
        "https://web.archive.org/web/20240814010207id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/building_running_and_managing_containers/managing-containers-by-using-the-rhel-web-console",
        "https://web.archive.org/web/20240815163611id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/building_running_and_managing_containers/assembly_working-with-containers_building-running-and-managing-containers",
        "https://web.archive.org/web/20260209201332id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/building_running_and_managing_containers/introduction-to-reproducible-container-builds_building-running-and-managing-containers",
        "https://web.archive.org/web/20260710213350id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/building_running_and_managing_containers/assembly_running-special-container-images_configuring-unified-configuration-for-rootless-podman",
        "https://web.archive.org/web/20260712001607id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/building_running_and_managing_containers/assembly_communicating-among-containers_building-running-and-managing-containers",
        "https://web.archive.org/web/20260712230127id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/building_running_and_managing_containers/assembly_monitoring-containers_configuring-unified-configuration-for-rootless-podman",
        "https://web.archive.org/web/20260713044257id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/building_running_and_managing_containers/using-the-container-tools-api_configuring-unified-configuration-for-rootless-podman",
        "https://web.archive.org/web/20261022102812id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/building_running_and_managing_containers/providing-feedback-on-red-hat-documentation",
        "https://web.archive.org/web/20261022102813id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/building_running_and_managing_containers/configuring-unified-configuration-for-rootless-podman",
        "https://web.archive.org/web/20261022102814id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/building_running_and_managing_containers/assembly_creating-and-restoring-container-checkpoints_configuring-unified-configuration-for-rootless-podman",
        "https://web.archive.org/web/20261022102814id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/building_running_and_managing_containers/assembly_using-podman-in-hpc-environment_configuring-unified-configuration-for-rootless-podman",
        "https://web.archive.org/web/20261022102814id_/https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/building_running_and_managing_containers/using-toolbx-for-development-and-troubleshooting_configuring-unified-configuration-for-rootless-podman",
      ],
    };
    const guides: ReadonlyArray<readonly [string, string]> = [
      ["rhel9-basic-system-settings", "configuring_basic_system_settings"],
      ["rhel9-dnf", "managing_software_with_the_dnf_tool"],
      ["rhel9-networking", "configuring_and_managing_networking"],
      ["rhel9-network-infrastructure-services", "managing_networking_infrastructure_services"],
      ["rhel9-security-hardening", "security_hardening"],
      ["rhel9-selinux", "using_selinux"],
      ["rhel9-firewalls", "configuring_firewalls_and_packet_filters"],
      ["rhel9-storage", "managing_storage_devices"],
      ["rhel9-lvm", "configuring_and_managing_logical_volumes"],
      ["rhel9-file-systems", "managing_file_systems"],
      ["rhel9-performance", "monitoring_and_managing_system_status_and_performance"],
      ["rhel9-kernel", "managing_monitoring_and_updating_the_kernel"],
      ["rhel9-systemd", "using_systemd_unit_files_to_customize_and_optimize_your_system"],
      ["rhel9-containers", "building_running_and_managing_containers"],
    ];
    return guides.map(([name, slug]) => new DocSource({
      name,
      type: "http",
      url: `https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/${slug}/`,
      format: "html",
      urls: rhel9WaybackUrls[name],
      // Pinned captures never change, and archive.org drops connections
      // under parallel load (4 of 14 guides failed at 3 per source):
      // one page at a time, refetched at most every 30 days.
      pageConcurrency: 1,
      minRefetchSeconds: 30 * 86_400,
      requestTimeoutMs: 60_000,
      deadlineMs: 900_000,
    }));
  })(),
  // ─── SteamOS / Steam Deck (Steamworks docs) ────────────────────

  // TOC - partner.steamgames.com/doc has been public since 2022. Every
  // page embeds the full nav (~357 links); urlPattern scopes to the
  // Deck/OS slice: steamdeck, proton, compat/verified, steamframe.
  new DocSource({
    name: "steamos",
    type: "http",
    url: "https://partner.steamgames.com/doc/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://partner.steamgames.com/doc/home",
    urlPattern: "^https://partner\\.steamgames\\.com/doc/steamhardware",
    pageConcurrency: 4,
  }),

  // ─── SteamDeckHQ guides ────────────────────────────────────────

  // Sitemap - community Steam Deck guides (WordPress/Yoast). The
  // tips-and-guides child sitemap is ~70 how-to guides; the post-*
  // sitemaps (~4k news posts) are deliberately not ingested.
  new DocSource({
    name: "steamdeckhq",
    type: "http",
    url: "https://steamdeckhq.com/",
    format: "html",
    discovery: "sitemap",
    discoveryUrl: "https://steamdeckhq.com/tips-and-guides-sitemap.xml",
    urlPattern: "^https://steamdeckhq\\.com/tips-and-guides/",
    pageConcurrency: 4,
  }),

  // ─── OpenZFS ───────────────────────────────────────────────────

  // TOC — ZFS on Linux/FreeBSD docs (Sphinx, hosted on GitHub Pages).
  // Repo docs/ is .rst (no native RST normaliser); the Sphinx index page
  // links the full tree. Readthedocs-style sitemap only lists versions
  // and per-version 404 stubs.
  new DocSource({
    name: "openzfs",
    type: "http",
    url: "https://openzfs.github.io/openzfs-docs/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://openzfs.github.io/openzfs-docs/",
    urlPattern: "openzfs\\.github\\.io/openzfs-docs/",
    urlExclude: "(/en/v[0-9]|/404\\.html|genindex|search\\.html|_static/|_sources/|#)",
  }),

  // Man pages - same site, separate source: the root-index toc crawl never
  // reaches /man/, so zpool-attach.8 (raidz expansion semantics) and
  // zpool-add.8 (vdev striping) never got in. The sitemap lists every man
  // page but with a stale /en/ path prefix (all 404), so crawl the toc from
  // the version index instead; tocDepth 2 because the version index only
  // links section index pages (1/, 4/, 5/, 7/, 8/) that link the man pages.
  new DocSource({
    name: "openzfs-man",
    type: "http",
    url: "https://openzfs.github.io/openzfs-docs/man/v2.4/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://openzfs.github.io/openzfs-docs/man/v2.4/",
    urlPattern: "openzfs\\.github\\.io/openzfs-docs/man/v2\\.4/",
    urlExclude: "(genindex|search\\.html|_static/|_sources/|#)",
    tocDepth: 2,
  }),

  // cr0x.net ZFS ops posts (third-party guidance: raidz2 sizing, capacity
  // planning, vdev growth, expansion-adjacent decision rules). Origin
  // unreachable from the fetcher (connect timeout, 2026-08-27), so pinned
  // Wayback raw captures per the AGENTS.md pattern. The raidz expansion
  // post itself (zfs-raidz-expansion-workarounds) has no archive capture -
  // add it once the origin recovers or the archive picks it up.
  new DocSource({
    name: "cr0x-zfs",
    type: "http",
    url: "https://cr0x.net/en/",
    format: "html",
    description:
      "cr0x.net ZFS operations posts (Wayback raw captures, origin unreachable): raidz2 sizing, capacity planning, vdev/special-vdev decisions, ARC/L2ARC, resilver/scrub tuning",
    pageConcurrency: 4,
    urls: [
      "https://web.archive.org/web/20260313065043id_/https://cr0x.net/en/zfs-10gbe-network-bottleneck/",
      "https://web.archive.org/web/20260312042728id_/https://cr0x.net/en/zfs-3-metrics-predict-pool-crash/",
      "https://web.archive.org/web/20260406175104id_/https://cr0x.net/en/zfs-acl-mapping-for-smb/",
      "https://web.archive.org/web/20260406175054id_/https://cr0x.net/en/zfs-acltype-posix-vs-nfsv4/",
      "https://web.archive.org/web/20260317183415id_/https://cr0x.net/en/zfs-arc-ram-free-myth/",
      "https://web.archive.org/web/20260317183403id_/https://cr0x.net/en/zfs-arc-ram-sizing/",
      "https://web.archive.org/web/20260317183415id_/https://cr0x.net/en/zfs-arc-sizing-too-much-cache/",
      "https://web.archive.org/web/20260313065032id_/https://cr0x.net/en/zfs-ashift-mismatch-detection/",
      "https://web.archive.org/web/20260313065043id_/https://cr0x.net/en/zfs-atime-performance-trap/",
      "https://web.archive.org/web/20260430185408id_/https://cr0x.net/en/zfs-autotrim-ssd-pools/",
      "https://web.archive.org/web/20260406175104id_/https://cr0x.net/en/zfs-backups-send-receive/",
      "https://web.archive.org/web/20260218003726id_/https://cr0x.net/en/zfs-by-id-wwn-device-paths/",
      "https://web.archive.org/web/20260618071955id_/https://cr0x.net/en/zfs-capacity-planning-for-growth/",
      "https://web.archive.org/web/20260312152712id_/https://cr0x.net/en/zfs-corrupt-labels-import-fix/",
      "https://web.archive.org/web/20260417194536id_/https://cr0x.net/en/zfs-ddt-ram-sizing/",
      "https://web.archive.org/web/20260417194547id_/https://cr0x.net/en/zfs-ddt-what-they-are/",
      "https://web.archive.org/web/20260417194547id_/https://cr0x.net/en/zfs-dedup-eats-ram/",
      "https://web.archive.org/web/20260630184446id_/https://cr0x.net/en/zfs-disaster-what-fails-first/",
      "https://web.archive.org/web/20260417045502id_/https://cr0x.net/en/zfs-dnodes-metadata-bottleneck/",
      "https://web.archive.org/web/20260417045502id_/https://cr0x.net/en/zfs-dnodesize-auto-metadata-boost/",
      "https://web.archive.org/web/20260417050520id_/https://cr0x.net/en/zfs-encryption-compression-order/",
      "https://web.archive.org/web/20260313065043id_/https://cr0x.net/en/zfs-encryption-without-performance-loss/",
      "https://web.archive.org/web/20260128082748id_/https://cr0x.net/en/zfs-feature-flag-portability/",
      "https://web.archive.org/web/20260422003832id_/https://cr0x.net/en/zfs-fio-vm-reality-profiles/",
      "https://web.archive.org/web/20260417045502id_/https://cr0x.net/en/zfs-glossary-vdev-txg-arc-spa/",
      "https://web.archive.org/web/20260311121723id_/https://cr0x.net/en/zfs-hdd-only-pool-tuning/",
      "https://web.archive.org/web/20260630184434id_/https://cr0x.net/en/zfs-hot-swap-strategy/",
      "https://web.archive.org/web/20260313065043id_/https://cr0x.net/en/zfs-hybrid-hdd-ssd-nvme/",
      "https://web.archive.org/web/20260422003822id_/https://cr0x.net/en/zfs-iscsi-zvol-no-stutter/",
      "https://web.archive.org/web/20260417044855id_/https://cr0x.net/en/zfs-l2arc-cache-nothing/",
      "https://web.archive.org/web/20260417044856id_/https://cr0x.net/en/zfs-l2arc-on-nvme/",
      "https://web.archive.org/web/20260417044856id_/https://cr0x.net/en/zfs-l2arc-sata-ssd-worth-it/",
      "https://web.archive.org/web/20260417044856id_/https://cr0x.net/en/zfs-l2arc-sizing-small-wins/",
      "https://web.archive.org/web/20260313065043id_/https://cr0x.net/en/zfs-l2arc-ssd-cache/",
      "https://web.archive.org/web/20260613115512id_/https://cr0x.net/en/zfs-logbias-latency-throughput/",
      "https://web.archive.org/web/20260417050520id_/https://cr0x.net/en/zfs-lz4-compression-free-or-not/",
      "https://web.archive.org/web/20260311085537id_/https://cr0x.net/en/zfs-media-big-records-compression/",
      "https://web.archive.org/web/20260407151518id_/https://cr0x.net/en/zfs-metadata-only-reads-special-vdev/",
      "https://web.archive.org/web/20260417045502id_/https://cr0x.net/en/zfs-mirrors-random-io/",
      "https://web.archive.org/web/20260406175104id_/https://cr0x.net/en/zfs-mountpoint-mount-trap/",
      "https://web.archive.org/web/20260714150651id_/https://cr0x.net/en/zfs-mysql-write-burst-latency/",
      "https://web.archive.org/web/20260406175104id_/https://cr0x.net/en/zfs-no-space-left-lies/",
      "https://web.archive.org/web/20260618071943id_/https://cr0x.net/en/zfs-nvme-pool-latency-irqs-limits/",
      "https://web.archive.org/web/20260417045502id_/https://cr0x.net/en/zfs-partitions-thinking/",
      "https://web.archive.org/web/20260310191510id_/https://cr0x.net/en/zfs-pool-wont-import-fix-path/",
      "https://web.archive.org/web/20260317183415id_/https://cr0x.net/en/zfs-primarycache-arc-caching-rules/",
      "https://web.archive.org/web/20260222111125id_/https://cr0x.net/en/zfs-quota-vs-reservation/",
      "https://web.archive.org/web/20260422003833id_/https://cr0x.net/en/zfs-raidz2-sweet-spot/",
      "https://web.archive.org/web/20260313065043id_/https://cr0x.net/en/zfs-recordsize-compression-math/",
      "https://web.archive.org/web/20260313065043id_/https://cr0x.net/en/zfs-recordsize-file-performance/",
      "https://web.archive.org/web/20260417045502id_/https://cr0x.net/en/zfs-recordsize-migration-strategy/",
      "https://web.archive.org/web/20260313065043id_/https://cr0x.net/en/zfs-resilver-rebuild-speedup/",
      "https://web.archive.org/web/20260310105513id_/https://cr0x.net/en/zfs-scrub-silent-corruption/",
      "https://web.archive.org/web/20260406175105id_/https://cr0x.net/en/zfs-send-receive-dr-drill/",
      "https://web.archive.org/web/20260406175104id_/https://cr0x.net/en/zfs-send-stream-compatibility/",
      "https://web.archive.org/web/20260714150634id_/https://cr0x.net/en/zfs-sequential-read-throughput-tuning/",
      "https://web.archive.org/web/20260313065043id_/https://cr0x.net/en/zfs-sequential-resilver-speed/",
      "https://web.archive.org/web/20260613184228id_/https://cr0x.net/en/zfs-slog-sizing-how-much/",
      "https://web.archive.org/web/20260618071954id_/https://cr0x.net/en/zfs-slop-space-pools-feel-full/",
      "https://web.archive.org/web/20260407151518id_/https://cr0x.net/en/zfs-smart-zfs-error-correlation/",
      "https://web.archive.org/web/20260406175104id_/https://cr0x.net/en/zfs-snapshot-deletion-wont-delete/",
      "https://web.archive.org/web/20260406175104id_/https://cr0x.net/en/zfs-snapshot-naming-system/",
      "https://web.archive.org/web/20260220164102id_/https://cr0x.net/en/zfs-space-accounting-du-vs-zfs/",
      "https://web.archive.org/web/20260406175104id_/https://cr0x.net/en/zfs-special-small-blocks/",
      "https://web.archive.org/web/20260407151518id_/https://cr0x.net/en/zfs-special-vdev-failure-survival/",
      "https://web.archive.org/web/20260626142322id_/https://cr0x.net/en/zfs-special-vdev-metadata/",
      "https://web.archive.org/web/20260407151507id_/https://cr0x.net/en/zfs-special-vdev-sizing/",
      "https://web.archive.org/web/20260417045502id_/https://cr0x.net/en/zfs-ssd-pool-gc-collapse/",
      "https://web.archive.org/web/20260317183415id_/https://cr0x.net/en/zfs-sync-fast-or-unsafe/",
      "https://web.archive.org/web/20260313065043id_/https://cr0x.net/en/zfs-vdev-imbalance-slowest-vdev/",
      "https://web.archive.org/web/20260406175104id_/https://cr0x.net/en/zfs-vdev-removal-limits/",
      "https://web.archive.org/web/20260324205937id_/https://cr0x.net/en/zfs-vs-btrfs-snapshots-raid-recovery/",
      "https://web.archive.org/web/20260422003832id_/https://cr0x.net/en/zfs-vs-btrfs-where-it-hurts/",
      "https://web.archive.org/web/20260417050520id_/https://cr0x.net/en/zfs-vs-mdadm-mdraid-wins-loses/",
      "https://web.archive.org/web/20260311173407id_/https://cr0x.net/en/zfs-vs-storage-spaces-opaque/",
      "https://web.archive.org/web/20260407151518id_/https://cr0x.net/en/zfs-when-to-add-special-vdev/",
      "https://web.archive.org/web/20260309125903id_/https://cr0x.net/en/zfs-zpool-upgrade-when-to-wait/",
      "https://web.archive.org/web/20260417050510id_/https://cr0x.net/en/zfs-zstd-compression-levels/",
    ],
  }),

  // ─── Btrfs ─────────────────────────────────────────────────────

  // TOC — btrfs-progs Documentation/ is .rst; readthedocs sitemap only
  // lists version index pages, so we scrape the Sphinx index for the
  // full per-page list.
  new DocSource({
    name: "btrfs",
    type: "http",
    url: "https://btrfs.readthedocs.io/en/latest/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://btrfs.readthedocs.io/en/latest/",
    urlPattern: "btrfs\\.readthedocs\\.io/en/latest/",
    urlExclude: "(genindex|search\\.html|_static/|_sources/|#)",
  }),

  // ─── Linux Kernel Filesystems ──────────────────────────────────

  // TOC — covers xfs, ntfs/ntfs3, ext4, f2fs, btrfs (kernel-side), tmpfs,
  // fuse, overlayfs, etc. docs.kernel.org has no sitemap; the filesystems
  // index page lists all per-filesystem HTML files.
  new DocSource({
    name: "linux-fs",
    type: "http",
    url: "https://docs.kernel.org/filesystems/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://docs.kernel.org/filesystems/index.html",
    urlPattern: "docs\\.kernel\\.org/filesystems/",
    urlExclude: "(genindex|search\\.html|_static/|_sources/|#)",
  }),

  // ─── Samba ─────────────────────────────────────────────────────

  // MediaWiki — wiki.samba.org has the canonical setup/AD-DC/file-server
  // guides; project source-tree docs are XML manpages.
  new DocSource({
    name: "samba",
    type: "http",
    url: "https://wiki.samba.org/index.php/",
    format: "html",
    discovery: "mediawiki",
    discoveryUrl: "https://wiki.samba.org/api.php",
    urlPattern: "wiki\\.samba\\.org/index\\.php/",
    // wiki.samba.org resets connections (UND_ERR_SOCKET) under the default
    // 15-wide burst and 429s after; run 28 lost 452 of 579 pages. 3-wide
    // with a longer deadline gets them all.
    pageConcurrency: 3,
    deadlineMs: 1_800_000,
    urlExclude:
      "(Special:|Talk:|User:|File:|Template:|Category:|Help:|MediaWiki:|SambaWiki:)",
  }),

  // ─── restic ────────────────────────────────────────────────────

  // TOC — fast, encrypted, deduplicating backup program. Repo doc/ is
  // .rst; readthedocs sitemap only lists per-version index pages, so
  // we scrape the Sphinx index for per-page URLs.
  new DocSource({
    name: "restic",
    type: "http",
    url: "https://restic.readthedocs.io/en/stable/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://restic.readthedocs.io/en/stable/",
    urlPattern: "restic\\.readthedocs\\.io/en/stable/",
    urlExclude: "(genindex|search\\.html|_static/|_sources/|#)",
  }),

  // ─── BorgBackup ────────────────────────────────────────────────

  // TOC — deduplicating archiver with compression + authenticated
  // encryption. Repo docs/ is .rst; same readthedocs sitemap limitation
  // as restic, so we use the Sphinx index.
  new DocSource({
    name: "borgbackup",
    type: "http",
    url: "https://borgbackup.readthedocs.io/en/stable/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://borgbackup.readthedocs.io/en/stable/",
    urlPattern: "borgbackup\\.readthedocs\\.io/en/stable/",
    urlExclude: "(genindex|search\\.html|_static/|_sources/|#)",
  }),

  // ─── Servarr (*arr stack) ──────────────────────────────────────

  // Servarr Wiki - Sonarr, Radarr, Lidarr, Prowlarr + the shared 'servarr'
  // platform docs. The wiki keeps them under en/ (2027-01) and no longer has
  // Readarr or Whisparr pages.
  new DocSource({
    name: "servarr",
    type: "git",
    url: "https://github.com/Servarr/Wiki",
    format: "markdown",
    paths: ["en"],
    rootPath: "en",
  }),

  // ─── TRaSH-Guides ──────────────────────────────────────────────

  // MkDocs source - canonical quality-profile / custom-format / hardlink
  // guides for the *arr stack (~90MB repo, docs/ tree is markdown).
  // `includes/` (repo root) is sparse-checked out too: the docs reference
  // it via `--8<--` and `{! include-markdown !}` directives, and
  // `resolveTrashGuides` inlines them during ingest.
  new DocSource({
    name: "trash-guides",
    type: "git",
    url: "https://github.com/TRaSH-Guides/Guides",
    format: "markdown",
    paths: ["docs", "includes"],
    rootPath: "docs",
    resolveTrashGuides: true,
  }),

  // ─── Recyclarr ─────────────────────────────────────────────────

  // CLI that syncs TRaSH-Guides config into Sonarr/Radarr. docs/ tree
  // has architecture, decisions, reference sections.
  new DocSource({
    name: "recyclarr",
    type: "git",
    url: "https://github.com/recyclarr/recyclarr",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // ─── Bazarr ────────────────────────────────────────────────────

  // GitHub wiki — subtitle automation for Sonarr/Radarr libraries.
  new DocSource({
    name: "bazarr",
    type: "git",
    url: "https://github.com/morpheus65535/bazarr.wiki",
    format: "markdown",
  }),

  // ─── Jellyfin ──────────────────────────────────────────────────

  // Docusaurus source for jellyfin.org (the previous jellyfin-docs
  // repo is archived; jellyfin.org is the live source).
  new DocSource({
    name: "jellyfin",
    type: "git",
    url: "https://github.com/jellyfin/jellyfin.org",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // ─── Overseerr ─────────────────────────────────────────────────

  // In-tree docs/ for the Plex-native request manager (markdown).
  new DocSource({
    name: "overseerr",
    type: "git",
    url: "https://github.com/sct/overseerr",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // ─── Seerr ────────────────────────────────────────────────

  // Jellyfin/Emby-native Overseerr fork (renamed from jellyseerr in 2025);
  // in-tree docs/ mixes .mdx + .md.
  new DocSource({
    name: "seerr",
    type: "git",
    url: "https://github.com/seerr-team/seerr",
    format: "mdx",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // --- *arr API specs ----------------------------------------------------

  // OpenAPI 3.0 JSON, auto-generated from C# controllers.

  // Sonarr V3 API - tv show management.
  new DocSource({
    name: "sonarr-api-v3",
    type: "http",
    url: "https://sonarr.tv/docs/api/",
    format: "openapi",
    discovery: "openapi",
    discoveryUrl: "https://raw.githubusercontent.com/Sonarr/Sonarr/develop/src/Sonarr.Api.V3/openapi.json",
  }),

  // Sonarr V5 API - tv show management (v5-only endpoints).
  new DocSource({
    name: "sonarr-api-v5",
    type: "http",
    url: "https://sonarr.tv/docs/api/",
    format: "openapi",
    discovery: "openapi",
    discoveryUrl: "https://raw.githubusercontent.com/Sonarr/Sonarr/v5-develop/src/Sonarr.Api.V5/openapi.json",
  }),

  // Radarr API - movie collection management.
  new DocSource({
    name: "radarr-api",
    type: "http",
    url: "https://radarr.video/docs/api/",
    format: "openapi",
    discovery: "openapi",
    discoveryUrl: "https://raw.githubusercontent.com/Radarr/Radarr/develop/src/Radarr.Api.V3/openapi.json",
  }),

  // Lidarr API - music collection management.
  new DocSource({
    name: "lidarr-api",
    type: "http",
    url: "https://lidarr.audio/docs/api/",
    format: "openapi",
    discovery: "openapi",
    discoveryUrl: "https://raw.githubusercontent.com/Lidarr/Lidarr/develop/src/Lidarr.Api.V1/openapi.json",
  }),

  // Readarr API - book/audiobook collection management.
  new DocSource({
    name: "readarr-api",
    type: "http",
    url: "https://readarr.com/docs/api/",
    format: "openapi",
    discovery: "openapi",
    discoveryUrl: "https://raw.githubusercontent.com/Readarr/Readarr/develop/src/Readarr.Api.V1/openapi.json",
  }),

  // Prowlarr API - indexer/tracker management.
  new DocSource({
    name: "prowlarr-api",
    type: "http",
    url: "https://prowlarr.com/docs/api/",
    format: "openapi",
    discovery: "openapi",
    discoveryUrl: "https://raw.githubusercontent.com/Prowlarr/Prowlarr/develop/src/Prowlarr.Api.V1/openapi.json",
  }),

  // Whisparr API - adult content management.
  new DocSource({
    name: "whisparr-api",
    type: "http",
    url: "https://whisparr.com/docs/api/",
    format: "openapi",
    discovery: "openapi",
    // `develop` no longer exists (default branch is v2-develop, no spec);
    // the v3 spec is published on eros-api-docs (2026-10, 177 paths).
    discoveryUrl: "https://raw.githubusercontent.com/Whisparr/Whisparr/eros-api-docs/src/Whisparr.Api.V3/openapi.json",
  }),

  // --- Infrastructure APIs --------------------------------------------------

  // Grafana HTTP API - Swagger 2.0 JSON, merged from go-swagger annotations.
  // Covers datasources, dashboards, folders, teams, users, orgs, alerts, annotations.
  new DocSource({
    name: "grafana-api",
    type: "http",
    url: "https://grafana.com/docs/grafana/latest/developers/http_api/",
    format: "openapi",
    discovery: "openapi",
    discoveryUrl: "https://raw.githubusercontent.com/grafana/grafana/main/public/api-merged.json",
  }),

  // Prometheus HTTP API - OpenAPI 3.1 YAML, golden file from testdata.
  // Covers query, query_range, metadata, labels, series, targets, rules, alerts, status, admin.
  new DocSource({
    name: "prometheus-api",
    type: "http",
    url: "https://prometheus.io/docs/prometheus/latest/querying/api/",
    format: "openapi",
    discovery: "openapi",
    discoveryUrl: "https://raw.githubusercontent.com/prometheus/prometheus/main/web/api/v1/testdata/openapi_3.1_golden.yaml",
  }),

  // Tailscale REST API - OpenAPI 3.x, served live by the Tailscale API.
  // Covers devices, DNS, keys, logging, ACL policy, invites, tailnet management.
  new DocSource({
    name: "tailscale-api",
    type: "http",
    url: "https://tailscale.com/api",
    format: "openapi",
    discovery: "openapi",
    discoveryUrl: "https://api.tailscale.com/api/v2?outputOpenapiSchema=true",
  }),

  // --- More tools & docs -------------------------------------------------

  // Helix editor - mdBook markdown in book/src/ (summary, commands, config, keymap).
  new DocSource({
    name: "helix",
    type: "git",
    url: "https://github.com/helix-editor/helix",
    format: "markdown",
    paths: ["book/src"],
    rootPath: "book/src",
  }),

  // Transmission - markdown docs in docs/ (RPC spec, building, config, blocklists).
  new DocSource({
    name: "transmission",
    type: "git",
    url: "https://github.com/transmission/transmission",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // Navidrome - Hugo/Docusaurus website (Subsonic-compatible music server docs).
  new DocSource({
    name: "navidrome",
    type: "git",
    url: "https://github.com/navidrome/website",
    format: "markdown",
    paths: ["content"],
    rootPath: "content",
  }),

  // --- qBittorrent --------------------------------------------------------

  // GitHub wiki - BitTorrent client setup, Web UI API, search plugins.
  new DocSource({
    name: "qbittorrent",
    type: "git",
    url: "https://github.com/qbittorrent/qBittorrent.wiki",
    format: "markdown",
  }),

  // ─── SABnzbd ───────────────────────────────────────────────────

  // Jekyll source for sabnzbd.org — wiki/ subdir holds the canonical
  // setup/configuration/scripts docs.
  new DocSource({
    name: "sabnzbd",
    type: "git",
    url: "https://github.com/sabnzbd/sabnzbd.github.io",
    format: "markdown",
    paths: ["wiki"],
    rootPath: "wiki",
  }),

  // ─── Gluetun ───────────────────────────────────────────────────

  // VPN container commonly fronting the *arr stack. Whole wiki repo
  // (setup/, faq/, errors/, contributing/).
  new DocSource({
    name: "gluetun",
    type: "git",
    url: "https://github.com/qdm12/gluetun-wiki",
    format: "markdown",
  }),

  // ─── ntfy ──────────────────────────────────────────────────────

  // Pub/sub push-notification service (HTTP POST → phone/desktop).
  // Site docs.ntfy.sh is mkdocs material — no llms.txt / sitemap —
  // but docs/ in the upstream repo is canonical markdown.
  new DocSource({
    name: "ntfy",
    type: "git",
    url: "https://github.com/binwiederhier/ntfy",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // ─── slskd ─────────────────────────────────────────────────────

  // Modern client-server daemon for the Soulseek file-sharing network
  // (the headless counterpart to the closed-source SoulseekQt client).
  // No site docs / llms.txt / sitemap — docs/ in the upstream repo is
  // the canonical source (config, docker, relay, reverse-proxy, vpn).
  new DocSource({
    name: "slskd",
    type: "git",
    url: "https://github.com/slskd/slskd",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // ─── Liftosaur ─────────────────────────────────────────────────

  // Open-source weightlifting tracker PWA driven by Liftoscript, a
  // JavaScript-like DSL for describing workout programs / progressions.
  // No site llms.txt / sitemap — but the repo carries two canonical
  // markdown trees:
  //   docs/content/ — the published docs (liftoscript, REST api, mcp)
  //   llms/         — LLM-targeted reference (condensed Liftoscript ref,
  //                   worked examples, built-in exercise list)
  // Both are pulled; the subdir prefix keeps the tutorial docs distinct
  // from the LLM reference and avoids the liftoscript.md name collision.
  new DocSource({
    name: "liftosaur",
    type: "git",
    url: "https://github.com/astashov/liftosaur",
    format: "markdown",
    paths: ["docs/content", "llms"],
    description:
      "Liftosaur weightlifting tracker — Liftoscript DSL, REST API, MCP server, exercise reference",
  }),

  // ─── Smart home / IoT ──────────────────────────────────────────

  // Home Assistant - the git repo keeps content as Jekyll .markdown
  // files (outside the git ingestor's .md/.mdx walk), so the working
  // route is the flat 4040-URL sitemap on the server-rendered site.
  // urlPattern keeps the doc corpus (integrations + actions/triggers/
  // conditions/template-functions references + guides), drops the
  // 633-post blog and marketing pages (~3.3k pages remain).
  new DocSource({
    name: "home-assistant",
    type: "http",
    url: "https://www.home-assistant.io/",
    format: "html",
    discovery: "sitemap",
    discoveryUrl: "https://www.home-assistant.io/sitemap.xml",
    urlPattern:
      "home-assistant\\.io/(integrations|actions|template-functions|triggers|conditions|docs|dashboards|more-info|faq|voice_control|installation|getting-started|common-tasks|help|cloud)/",
    pageConcurrency: 4, // Netlify timeouts at 8-wide; 4-wide keeps throughput
    deadlineMs: 2_400_000, // ~3.3k pages with Netlify timeouts need 30-35 min
  }),

  // Zigbee2MQTT - VuePress site sourced from the repo's docs/ tree:
  // hand-written guides (guide/, advanced/) plus ~5.2k generated
  // per-device pairing/config pages (devices/). All markdown.
  new DocSource({
    name: "zigbee2mqtt",
    type: "git",
    url: "https://github.com/Koenkk/zigbee2mqtt.io",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // Z-Wave JS - the reference open Z-Wave stack (and the driver behind
  // Home Assistant's Z-Wave integration). Monorepo; docs/ is the whole
  // published site corpus (~135 markdown pages).
  new DocSource({
    name: "zwave-js",
    type: "git",
    url: "https://github.com/zwave-js/zwave-js",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // ESPHome - Astro site; content lives as MDX under src/content/docs
  // (~837 pages: components, guides, cookbook). Repo was renamed from
  // esphome/esphome-docs; default branch is `current`.
  new DocSource({
    name: "esphome",
    type: "git",
    url: "https://github.com/esphome/esphome.io",
    format: "mdx",
    paths: ["src/content/docs"],
    rootPath: "src/content/docs",
  }),

  // Matter (CSA / Project CHIP) - docs/ tree of the connectedhomeip
  // monorepo: getting-started, guides, cluster/device-type dev, testing
  // (~196 markdown pages). Sparse checkout keeps the giant repo cheap.
  new DocSource({
    name: "matter",
    type: "git",
    url: "https://github.com/project-chip/connectedhomeip",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // OpenThread - the open Thread implementation; ot-docs is the
  // openthread.io site source (guides/codelabs/reference, ~62 markdown
  // pages under site/en; zh-cn translation dropped).
  new DocSource({
    name: "openthread",
    type: "git",
    url: "https://github.com/openthread/ot-docs",
    format: "markdown",
    paths: ["site/en"],
    rootPath: "site/en",
  }),

  // Athom (ESPHome/Tasmota pre-flashed devices) - Wix store whose
  // product pages double as the device docs (specs, GPIO pinouts,
  // setup steps), server-rendered so plain fetch works. The Wix
  // sitemap index lists them under /blank-1/ (~127 pages) plus the
  // per-protocol category pages. Wix pages are ~2.3MB of HTML each,
  // so keep the burst modest.
  new DocSource({
    name: "athom",
    type: "http",
    url: "https://www.athom.tech/",
    format: "html",
    discovery: "sitemap-index",
    discoveryUrl: "https://www.athom.tech/sitemap.xml",
    urlPattern:
      "athom\\.tech/(blank-1|post/|esphome|wled|tasmota|bthome|zigbee|homekit|home-bridge)",
    pageConcurrency: 6,
  }),

  // AirGradient - open-hardware air-quality monitors. Docs are the
  // /documentation/ tree (build instructions + ~36 KB articles) on the
  // server-rendered Kirby site; no sitemap, so harvest the listing
  // page's hrefs. Bare /documentation/ (the listing itself) is dropped
  // by the urlPattern requiring a subpath.
  new DocSource({
    name: "airgradient",
    type: "http",
    url: "https://www.airgradient.com/documentation/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://www.airgradient.com/documentation/",
    urlPattern: "airgradient\\.com/documentation/[a-z0-9-]+/",
  }),

  // OpenAQ -- open air quality data platform. Starlight/Astro docs site
  // with guide sections (about, using-the-api, examples, resources,
  // errors, aws). Excludes /api/operations/ auto-generated endpoint
  // pages covered by the openaq-api OpenAPI source.
  new DocSource({
    name: "openaq",
    type: "http",
    url: "https://docs.openaq.org/",
    format: "html",
    discovery: "sitemap",
    discoveryUrl: "https://docs.openaq.org/sitemap-index.xml",
    urlPattern: "docs\\.openaq\\.org/",
    // The sitemap lists version comparison pages (<version>...latest) that 404.
    urlExclude: "api/operations/|/version/[^/]*\\.\\.\\.",
  }),

  // ─── S3-compatible object storage (MinIO alternatives) ─────────

  // Silo (pgsty/silo) - community-maintained MinIO fork. The docs site
  // carries BOTH the fork-specific pages (migration, compatibility audit,
  // manifesto, release notes) AND a full mirror of the MinIO server docs
  // tree (/administration, /operations, /reference, ...), which also covers
  // the "minio" content since min.io's own docs went AIStor-only. Every
  // page serves clean markdown at <url>/index.md (text/markdown), so we
  // harvest the /docs/ sidebar TOC and append the suffix (preNormalised
  // path, Turndown bypassed). baseUrl is the site ROOT (not /docs/)
  // because the sidebar links are root-absolute (/administration/...)
  // and toc filters harvested URLs to those under baseUrl. /_print/ is
  // the docsy print view (full duplicate), /zh/ the Chinese mirror.
  new DocSource({
    name: "silo",
    type: "http",
    url: "https://silo.pgsty.com/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://silo.pgsty.com/docs/",
    urlPattern: "silo\\.pgsty\\.com/",
    urlExclude: "(_print/|/zh/|/tags/|/categories/|favicon|\\.xml)",
    urlSuffix: "/index.md",
  }),

  // Garage (Deuxfleurs) - geo-distributed S3 store. Website documentation
  // is built from doc/book/ in the repo (Gitea; default branch is main-v2,
  // which plain clone follows).
  new DocSource({
    name: "garage",
    type: "git",
    url: "https://git.deuxfleurs.fr/Deuxfleurs/garage",
    format: "markdown",
    paths: ["doc/book"],
    rootPath: "doc/book",
  }),

  // SeaweedFS - docs live in the GitHub wiki (separate cloneable repo).
  new DocSource({
    name: "seaweedfs",
    type: "git",
    url: "https://github.com/seaweedfs/seaweedfs.wiki",
    format: "markdown",
  }),

  // RustFS - MinIO-clone in Rust. Fumadocs site; English content tree only
  // (de/fr/ja/zh siblings dropped).
  new DocSource({
    name: "rustfs",
    type: "git",
    url: "https://github.com/rustfs/docs.rustfs.com",
    format: "markdown",
    paths: ["content/en"],
    rootPath: "content/en",
  }),

  // Versity S3 Gateway - S3 facade over POSIX/other backends. Docs live in
  // the GitHub wiki (POSIX versioning design, terraform-backend notes, ...).
  new DocSource({
    name: "versitygw",
    type: "git",
    url: "https://github.com/versity/versitygw.wiki",
    format: "markdown",
  }),

  // Ceph RADOS Gateway - the broadest S3 API coverage of the self-hosted
  // set (versioning, object lock, policies, SSE). Sphinx dirhtml site;
  // scrape the radosgw section only (full Ceph docs are out of scope).
  new DocSource({
    name: "ceph-rgw",
    type: "http",
    url: "https://docs.ceph.com/en/latest/radosgw/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://docs.ceph.com/en/latest/radosgw/",
    urlPattern: "docs\\.ceph\\.com/en/latest/radosgw/",
    urlExclude: "(_static/|_sources/|genindex|search)",
  }),

  // ─── Data residency / sovereignty law, per Supabase region ──────
  //
  // Primary data-protection statutes (plus residency-adjacent material)
  // for every jurisdiction Supabase lets a user deploy a project to.
  // Jurisdiction list verified against the region enum in
  // supabase/supabase packages/shared-data/regions.ts (17 AWS regions:
  // 4x US, ca-central-1, eu-west-1/2/3, eu-central-1/2, eu-north-1,
  // ap-south-1, ap-southeast-1/2, ap-northeast-1/2, sa-east-1).
  //
  // Several official sources are unfetchable directly (AWS WAF JS
  // challenge: eur-lex.europa.eu, legislation.gov.uk; bot-blocked:
  // legifrance.gouv.fr; geo/egress-blocked from the fetcher: codes.ohio.gov)
  // so those come from Wayback Machine raw captures (the `id_` suffix
  // serves the original bytes without the Wayback toolbar). Statute text
  // changes slowly, so a pinned capture is acceptable - the capture date
  // is in the URL. Wayback rate-limits aggressively, hence the low
  // pageConcurrency and raised requestTimeoutMs on sources using it.

  // US regions (us-west-1 CA, us-west-2 OR, us-east-1 VA, us-east-2 OH).
  // No federal comprehensive privacy law exists; these are the four
  // states' statutes. Ohio has NO comprehensive consumer privacy law
  // (HB 376/HB 345 both died in committee) - ORC Chapter 1354 is the
  // 2018 Data Protection Act, a cybersecurity safe-harbor law, included
  // as the adjacent Ohio material. Oregon's official oregonlegislature.gov
  // blocks the fetcher network, so OCPA comes from oregon.public.law
  // (unofficial but current and complete, sections 646A.570-.589).
  new DocSource({
    name: "privacy-laws-us",
    type: "http",
    url: "https://law.lis.virginia.gov/",
    format: "html",
    description:
      "US state privacy laws for Supabase US regions: CCPA/CPRA (California), VCDPA (Virginia), OCPA (Oregon), Ohio ORC ch. 1354 cybersecurity safe harbor (Ohio has no comprehensive consumer privacy law)",
    urls: [
      // California - CCPA as amended by CPRA (Civ. Code title 1.81.5).
      // leginfo.legislature.ca.gov 403s every client since ~2026-10-08 (bot
      // and browser UA alike), so pin a Wayback capture of the same page.
      "https://web.archive.org/web/20261003081430id_/https://leginfo.legislature.ca.gov/faces/codes_displayText.xhtml?division=3.&part=4.&lawCode=CIV&title=1.81.5",
      // Virginia - Consumer Data Protection Act (Va. Code ch. 53)
      "https://law.lis.virginia.gov/vacodefull/title59.1/chapter53/",
      // Ohio - ORC Chapter 1354 (Data Protection Act, cyber safe harbor)
      "https://web.archive.org/web/2025id_/https://codes.ohio.gov/ohio-revised-code/chapter-1354",
      "https://web.archive.org/web/20211015053417id_/https://codes.ohio.gov/ohio-revised-code/section-1354.01",
      "https://web.archive.org/web/20210702183838id_/https://codes.ohio.gov/ohio-revised-code/section-1354.02",
      "https://web.archive.org/web/20211015060427id_/https://codes.ohio.gov/ohio-revised-code/section-1354.03",
      "https://web.archive.org/web/20211015061619id_/https://codes.ohio.gov/ohio-revised-code/section-1354.04",
      "https://web.archive.org/web/20211015060309id_/https://codes.ohio.gov/ohio-revised-code/section-1354.05",
      // Oregon - Consumer Privacy Act (ORS 646A.570-646A.589)
      "https://oregon.public.law/statutes/ors_646a.570",
      "https://oregon.public.law/statutes/ors_646a.571",
      "https://oregon.public.law/statutes/ors_646a.572",
      "https://oregon.public.law/statutes/ors_646a.573",
      "https://oregon.public.law/statutes/ors_646a.574",
      "https://oregon.public.law/statutes/ors_646a.575",
      "https://oregon.public.law/statutes/ors_646a.576",
      "https://oregon.public.law/statutes/ors_646a.577",
      "https://oregon.public.law/statutes/ors_646a.578",
      "https://oregon.public.law/statutes/ors_646a.579",
      "https://oregon.public.law/statutes/ors_646a.580",
      "https://oregon.public.law/statutes/ors_646a.581",
      "https://oregon.public.law/statutes/ors_646a.582",
      "https://oregon.public.law/statutes/ors_646a.583",
      "https://oregon.public.law/statutes/ors_646a.584",
      "https://oregon.public.law/statutes/ors_646a.585",
      "https://oregon.public.law/statutes/ors_646a.586",
      "https://oregon.public.law/statutes/ors_646a.587",
      "https://oregon.public.law/statutes/ors_646a.588",
      "https://oregon.public.law/statutes/ors_646a.589",
    ],
    pageConcurrency: 3,
    requestTimeoutMs: 60_000,
  }),

  // Canada (ca-central-1 is in Montreal): federal PIPEDA applies everywhere,
  // Quebec's Law 25 (modernized private-sector act, P-39.1) is the
  // provincial statute with real residency teeth.
  new DocSource({
    name: "privacy-laws-canada",
    type: "http",
    url: "https://laws-lois.justice.gc.ca/",
    format: "html",
    description:
      "Canadian data protection law for the Supabase ca-central-1 region: PIPEDA (federal) and Quebec Law 25 (Act respecting the protection of personal information in the private sector)",
    urls: [
      // PIPEDA via a pinned Wayback raw capture: laws-lois.justice.gc.ca sits
      // behind a Cloudflare managed challenge (403 cf-mitigated: challenge,
      // any UA, from the build runner and the dev box, since 2026-12-11).
      "https://web.archive.org/web/20261208235256id_/https://laws-lois.justice.gc.ca/eng/acts/P-8.6/FullText.html",
      // Quebec Law 25 via a pinned Wayback raw capture: since 2026-10
      // legisquebec.gouv.qc.ca 502s the dev box and 403s the router with
      // any UA (it 403'd only the bot UA before). Statutes change slowly.
      "https://web.archive.org/web/20250924145036id_/https://www.legisquebec.gouv.qc.ca/en/document/cs/P-39.1",
    ],
    userAgent: BROWSER_UA,
  }),

  // Europe regions: eu-west-1 (Ireland), eu-west-2 (London), eu-west-3
  // (Paris), eu-central-1 (Frankfurt), eu-central-2 (Zurich), eu-north-1
  // (Stockholm). GDPR is the superset instrument; the rest are national
  // implementing/supplementing acts. Language caveats: France and Sweden
  // publish French/Swedish only; Germany's BDSG and Switzerland's FADP
  // are official English translations (fedlex marks EN as non-binding).
  // France's capture is the 2021 consolidated text (later amendments not
  // reflected). legislation.gov.uk `data.htm` = whole-act single page.
  new DocSource({
    name: "privacy-laws-europe",
    type: "http",
    url: "https://www.irishstatutebook.ie/",
    format: "html",
    description:
      "European data protection law for Supabase EU/UK/CH regions: EU GDPR, UK GDPR + UK DPA 2018, Ireland DPA 2018, Germany BDSG, France Loi Informatique et Libertes, Sweden Dataskyddslagen, Switzerland FADP",
    urls: [
      // EU GDPR (Regulation 2016/679)
      "https://web.archive.org/web/2024id_/https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32016R0679",
      // UK GDPR (retained EU law version) + Data Protection Act 2018
      "https://web.archive.org/web/2025id_/https://www.legislation.gov.uk/eur/2016/679/data.htm",
      "https://web.archive.org/web/2025id_/https://www.legislation.gov.uk/ukpga/2018/12/data.htm",
      // Ireland - Data Protection Act 2018
      "https://www.irishstatutebook.ie/eli/2018/act/7/enacted/en/html",
      // Germany - BDSG (official English translation)
      "https://www.gesetze-im-internet.de/englisch_bdsg/englisch_bdsg.html",
      // France - Loi 78-17 Informatique et Libertes (French, 2021 capture)
      "https://web.archive.org/web/20210123054454id_/https://www.legifrance.gouv.fr/loda/id/JORFTEXT000000886460/",
      // Sweden - Dataskyddslagen 2018:218 (Swedish). riksdagen.se has a
      // broken IPv6 route that hangs undici's fetch (curl -6 times out
      // too); rkrattsbaser.gov.se is the official government
      // consolidated-statute DB and fetches cleanly.
      "https://rkrattsbaser.gov.se/sfst?bet=2018:218",
      // Switzerland - revFADP (fedlex filestore, English translation,
      // in-force 2023-09-01 version; the /eli/cc/2022/491/en landing
      // page is a JS app, the filestore URL is the raw document)
      "https://www.fedlex.admin.ch/filestore/fedlex.data.admin.ch/eli/cc/2022/491/20230901/en/html/fedlex-data-admin-ch-eli-cc-2022-491-20230901-en-html.html",
    ],
    pageConcurrency: 3,
    requestTimeoutMs: 60_000,
  }),

  // APAC regions: ap-south-1 (Mumbai), ap-southeast-1 (Singapore),
  // ap-southeast-2 (Sydney), ap-northeast-1 (Tokyo), ap-northeast-2
  // (Seoul). Caveats: India's DPDP Act 2023 has no official HTML full
  // text (egazette/indiacode are PDF/JS-only) - the PRS page is the
  // act summary + key provisions; Korea's KLRI English translation lags
  // the current statute (lawViewContent.do is the real content URL - the
  // lawView.do wrapper is an iframe shell); Australia's Privacy Act URL
  // pins the 2026-06-04 compilation (the /latest/ path serves a JS shell
  // - the dated epub-extracted HTML is the real text; old compilations
  // stay fetchable but lag future recompilations).
  new DocSource({
    name: "privacy-laws-apac",
    type: "http",
    url: "https://sso.agc.gov.sg/",
    format: "html",
    description:
      "APAC data protection law for Supabase APAC regions: India DPDP Act 2023 (PRS summary), Singapore PDPA, Japan APPI, South Korea PIPA, Australia Privacy Act 1988 + OAIC Australian Privacy Principles",
    urls: [
      // India - DPDP Act 2023 (summary + key provisions; full text is
      // PDF-only on egazette)
      "https://prsindia.org/billtrack/digital-personal-data-protection-bill-2023",
      // Singapore - Personal Data Protection Act 2012
      "https://sso.agc.gov.sg/Act/PDPA2012",
      // Japan - Act on the Protection of Personal Information (official
      // English translation)
      "https://www.japaneselawtranslation.go.jp/en/laws/view/4241",
      // South Korea - Personal Information Protection Act (KLRI English)
      "https://elaw.klri.re.kr/eng_service/lawViewContent.do?hseq=53044&lang=ENG",
      // Australia - Privacy Act 1988 (current compilation, full text incl.
      // Schedule 1 APPs) + OAIC regulator pages
      "https://www.legislation.gov.au/C2004A03712/2026-06-04/2026-06-04/text/original/epub/OEBPS/document_1/document_1.html",
      "https://www.oaic.gov.au/privacy/the-privacy-act",
      "https://www.oaic.gov.au/privacy/australian-privacy-principles/australian-privacy-principles-quick-reference",
    ],
    pageConcurrency: 3,
    requestTimeoutMs: 60_000,
    // sso.agc.gov.sg 403s the docs-ssh UA (browser UA passes).
    userAgent: BROWSER_UA,
  }),

  // Brazil (sa-east-1): LGPD, Lei 13.709/2018. planalto.gov.br publishes
  // Portuguese only; that is the authoritative text.
  new DocSource({
    name: "privacy-laws-brazil",
    type: "http",
    url: "https://www.planalto.gov.br/",
    format: "html",
    description:
      "Brazil LGPD (Lei 13.709/2018, Portuguese) - data protection law for the Supabase sa-east-1 region",
    // Pinned Wayback raw capture: since 2026-11-11 planalto.gov.br 302s the
    // law page to gov.br/planalto, an F5 captcha wall (429) for any client,
    // and Wayback captures from 2026-11 on are its "Acesso Negado" page.
    // 2026-10-27 is the full text (through Art. 65). Statutes change slowly.
    urls: [
      "https://web.archive.org/web/20261027174212id_/https://planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm",
    ],
    userAgent: BROWSER_UA,
  }),

  // ─── GPU / NVIDIA ────────────────────────────────────────────
  //
  // NVAPI reference (Doxygen HTML). The function docs live as anchors
  // inside per-group pages (group__*.html), all linked from
  // topics.html; struct pages (structNV_*.html) are linked from
  // annotated.html. `toc` discovery scrapes one page, so this is two
  // sources: `nvapi` (functions/groups) and `nvapi-structs` (structs).
  // No sitemap exists under docs.nvidia.com/gameworks (404). Stable,
  // decade-old Doxygen output; plain HTML, no JS rendering needed.
  new DocSource({
    // NVIDIA moved the GameWorks docs to archive.docs.nvidia.com (2026-10;
    // docs.nvidia.com 301s there).
    name: "nvapi",
    type: "http",
    url: "https://archive.docs.nvidia.com/gameworks/content/gameworkslibrary/coresdk/nvapi/",
    format: "html",
    discovery: "toc",
    discoveryUrl:
      "https://archive.docs.nvidia.com/gameworks/content/gameworkslibrary/coresdk/nvapi/topics.html",
    urlPattern: "coresdk/nvapi/",
    description: "NVAPI function reference (per-group Doxygen pages)",
  }),

  new DocSource({
    name: "nvapi-structs",
    type: "http",
    url: "https://archive.docs.nvidia.com/gameworks/content/gameworkslibrary/coresdk/nvapi/",
    format: "html",
    discovery: "toc",
    discoveryUrl:
      "https://archive.docs.nvidia.com/gameworks/content/gameworkslibrary/coresdk/nvapi/annotated.html",
    urlPattern: "coresdk/nvapi/",
    description: "NVAPI struct/enum reference (annotated Doxygen index)",
  }),

  // The official NVAPI SDK headers from GitHub (the repo's docs/ dir is
  // a CHM+PDF, not mirrorable). Ground truth for struct byte layouts and
  // MAKE_NVAPI_VERSION constants when writing bindings - the Doxygen
  // pages don't carry those. Root-level *.h files are the payload;
  // TxtNormaliser wraps them as fenced markdown (same path as ietf-rfc).
  // No sparse paths: cone-mode sparse-checkout always includes root
  // files anyway, and restricting scanRoots would drop them.
  new DocSource({
    name: "nvapi-headers",
    type: "git",
    url: "https://github.com/NVIDIA/nvapi",
    format: "txt",
    description: "NVAPI SDK C headers (nvapi.h, NvApiDriverSettings.h, ...)",
  }),

  // PenguinBurner - Linux NVIDIA undervolt/OC tool. Its docs/ markdown
  // covers the NVAPI shim, adaptive/auto undervolt, curve editor, and
  // Afterburner profile import. drivers/nvidia/hidden_nvapi_vf.py is the
  // reverse-engineered reference for the undocumented client VF-points
  // API (struct layouts the official headers omit) - mirrored as fenced
  // text via penguinburner-src alongside the Afterburner importers and
  // the C++ NVAPI shim.
  new DocSource({
    name: "penguinburner",
    type: "git",
    url: "https://github.com/jpietek/PenguinBurner",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
    description: "PenguinBurner docs (Linux NVIDIA UV/OC, nvapi-shim, adaptive-uv)",
  }),

  new DocSource({
    name: "penguinburner-src",
    type: "git",
    url: "https://github.com/jpietek/PenguinBurner",
    format: "txt",
    paths: [
      "drivers/nvidia",
      "integrations/afterburner",
      "overlay/native/nvapi_shim",
    ],
    description:
      "PenguinBurner binding reference (hidden NVAPI VF-points, Afterburner import, C++ shim)",
  }),

  // ─── AWS, sharded per service (kept last - slowest tier) ──────
  //
  // Each AWS service publishes its own llms.txt with .md page URLs.
  // We shard the umbrella 'aws' DocSource into per-service entries so
  // (a) one slow/broken service doesn't drag the whole AWS fetch over
  //     the per-source deadline,
  // (b) the regression guard runs per-service (s3 dropping by 50%
  //     trips even if the rest of AWS looks fine),
  // (c) agents can scope searches to one service:
  //     docs_search(query='cold start', source='aws-lambda').
  //
  // The previous umbrella source pulled ~14k pages through llms-index
  // discovery; sharding splits that into independent fetches.
  ...((): readonly DocSource[] => {
    type AwsShard = readonly [name: string, llmsPath: string];
    const shards: readonly AwsShard[] = [
      ["aws-lambda",          "lambda/latest/dg"],
      ["aws-s3",              "AmazonS3/latest/userguide"],
      ["aws-cloudfront",      "AmazonCloudFront/latest/DeveloperGuide"],
      ["aws-iam",             "IAM/latest/UserGuide"],
      ["aws-dynamodb",        "amazondynamodb/latest/developerguide"],
      ["aws-cloudformation",  "AWSCloudFormation/latest/UserGuide"],
      ["aws-vpc",             "vpc/latest/userguide"],
      ["aws-ec2",             "AWSEC2/latest/UserGuide"],
      ["aws-rds",             "AmazonRDS/latest/UserGuide"],
      ["aws-dms",             "dms/latest/userguide"],
      ["aws-aurora",          "AmazonRDS/latest/AuroraUserGuide"],
      ["aws-redshift",        "redshift/latest/dg"],
      ["aws-glue",            "glue/latest/dg"],
      ["aws-kinesis",         "streams/latest/dev"],
      ["aws-sqs",             "AWSSimpleQueueService/latest/SQSDeveloperGuide"],
      ["aws-sns",             "sns/latest/dg"],
      ["aws-ecs",             "AmazonECS/latest/developerguide"],
      ["aws-eks",             "eks/latest/userguide"],
      ["aws-secretsmanager",  "secretsmanager/latest/userguide"],
      ["aws-systems-manager", "systems-manager/latest/userguide"],
      ["aws-cognito",         "cognito/latest/developerguide"],
      ["aws-apigateway",      "apigateway/latest/developerguide"],
      ["aws-eventbridge",     "eventbridge/latest/userguide"],
      ["aws-step-functions",  "step-functions/latest/dg"],
      ["aws-waf",             "waf/latest/developerguide"],
      ["aws-elb",             "elasticloadbalancing/latest/userguide"],
    ];
    return shards.map(([name, p]) => new DocSource({
      name,
      type: "http",
      url: `https://docs.aws.amazon.com/${p}/`,
      format: "markdown",
      discovery: "llms-txt",
      discoveryUrl: `https://docs.aws.amazon.com/${p}/llms.txt`,
    }));
  })(),

  // AWS API — multi-spec OpenAPI from APIs-guru/openapi-directory.
  // Sparse-clones APIs/amazonaws.com, converts latest version of each
  // core service spec to per-tag markdown.
  new DocSource({
    name: "aws-api",
    type: "git",
    url: "https://github.com/APIs-guru/openapi-directory",
    format: "openapi",
    paths: ["APIs/amazonaws.com"],
    rootPath: "APIs/amazonaws.com",
    discovery: "openapi-dir",
    urlPattern:
      "^(lambda|s3|cloudfront|iam|dynamodb|cloudformation|ec2|rds|sqs|sns|ecs|eks|secretsmanager|apigateway|apigatewayv2|eventbridge|stepfunctions|wafv2|elasticloadbalancingv2|cognito-idp|cognito-identity)$",
  }),

  // ─── Azure ────────────────────────────────────────────────────────────────
  //
  // MicrosoftDocs publishes Azure documentation across several GitHub
  // repos as Markdown. We use blobless git sparse-checkout to pull only
  // the service subdirectory from each repo, so even repos like the
  // main azure-docs monorepo (27 GB history) are cheap to fetch.
  //
  // Services from the main azure-docs monorepo are fetched as ONE source
  // with multiple sparse-checkout paths. Sharding into per-service sources
  // caused 8 parallel blobless clones of the same repo which exhausted
  // GitHub's concurrency throttle and all failed after retries.
  new DocSource({
    name: "azure",
    type: "git",
    url: "https://github.com/MicrosoftDocs/azure-docs",
    format: "markdown",
    paths: [
      "articles/app-service",
      "articles/azure-functions",
      "articles/container-apps",
      "articles/storage",
      "articles/service-bus-messaging",
      "articles/event-hubs",
      "articles/event-grid",
      "articles/api-management",
    ],
    rootPath: "articles",
  }),

  // Azure Kubernetes Service. MicrosoftDocs/azure-aks-docs went 404 on
  // 2026-11-25 (docs-ssh#61), so this walks learn.microsoft.com's sidebar
  // toc.json like azure-key-vault; pages answer `Accept: text/markdown`.
  new DocSource({
    name: "azure-aks",
    type: "http",
    url: "https://learn.microsoft.com/en-us/azure/aks/",
    format: "html",
    discovery: "mslearn",
    discoveryUrl: "https://learn.microsoft.com/en-us/azure/aks/toc.json",
    pageConcurrency: 6,
  }),

  // Azure Virtual Machines + Container Instances. MicrosoftDocs/azure-compute-docs
  // went private (anonymous clone asks for credentials; the GitHub API 404s it;
  // check-sources red since 2026-12-11), so these walk learn.microsoft.com's
  // sidebar toc.json like azure-aks and azure-key-vault.
  new DocSource({
    name: "azure-virtual-machines",
    type: "http",
    url: "https://learn.microsoft.com/en-us/azure/virtual-machines/",
    format: "html",
    discovery: "mslearn",
    discoveryUrl: "https://learn.microsoft.com/en-us/azure/virtual-machines/toc.json",
    pageConcurrency: 6,
  }),

  new DocSource({
    name: "azure-container-instances",
    type: "http",
    url: "https://learn.microsoft.com/en-us/azure/container-instances/",
    format: "html",
    discovery: "mslearn",
    discoveryUrl: "https://learn.microsoft.com/en-us/azure/container-instances/toc.json",
    pageConcurrency: 6,
  }),

  // Azure Key Vault. MicrosoftDocs/azure-security-docs went private in
  // 2026-10 (anonymous clone asks for credentials), so the pages come from
  // learn.microsoft.com itself: the sidebar toc.json per section lists
  // them (~270) and every page answers `Accept: text/markdown`.
  new DocSource({
    name: "azure-key-vault",
    type: "http",
    url: "https://learn.microsoft.com/en-us/azure/key-vault/",
    format: "html",
    discovery: "mslearn",
    discoveryUrl: ["general", "keys", "secrets", "certificates", "managed-hsm"]
      .map((s) => `https://learn.microsoft.com/en-us/azure/key-vault/${s}/toc.json`)
      .join(" "),
    pageConcurrency: 6,
  }),

  // Azure Monitor. MicrosoftDocs/azure-monitor-docs went private (404 to
  // anonymous clients, check-sources red since 2026-12-11), so this walks
  // learn.microsoft.com's sidebar toc.json like azure-aks.
  new DocSource({
    name: "azure-monitor",
    type: "http",
    url: "https://learn.microsoft.com/en-us/azure/azure-monitor/",
    format: "html",
    discovery: "mslearn",
    discoveryUrl: "https://learn.microsoft.com/en-us/azure/azure-monitor/toc.json",
    pageConcurrency: 6,
  }),

  // Microsoft Entra (Azure Active Directory) — entra-docs repo.
  new DocSource({
    name: "azure-entra",
    type: "git",
    url: "https://github.com/MicrosoftDocs/entra-docs",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // ─── Windows / PowerShell ─────────────────────────────────────────
  //
  // Same MicrosoftDocs-git pattern as the Azure sources above (blobless
  // sparse-checkout of markdown subtrees).

  // PowerShell - language + cmdlet reference + conceptual docs.
  // reference/<version>/ holds the per-module cmdlet pages for each
  // supported version (5.1, 7.4 LTS, 7.5, plus preview dirs); we take
  // only 7.5 (current stable) plus the version-agnostic docs-conceptual
  // tree so we don't mirror ~90%-duplicated cmdlet pages across versions.
  new DocSource({
    name: "powershell",
    type: "git",
    url: "https://github.com/MicrosoftDocs/PowerShell-Docs",
    format: "markdown",
    paths: ["reference/7.5", "reference/docs-conceptual"],
    rootPath: "reference",
  }),

  // WSL - Windows Subsystem for Linux. Docs live in the WSL/ dir at the
  // repo root (install, config, networking, enterprise, troubleshooting).
  new DocSource({
    name: "wsl",
    type: "git",
    url: "https://github.com/MicrosoftDocs/WSL",
    format: "markdown",
    paths: ["WSL"],
    rootPath: "WSL",
  }),

  // Windows Server - command-line reference (netsh + the full cmd.exe
  // command set under windows-commands/), TCP/IP and network-stack docs
  // (networking/), plus the small OpenSSH and performance-tuning admin
  // guides. All four subtrees are fetched as ONE source with multiple
  // sparse-checkout paths - sharding the same repo into per-subtree
  // sources exhausts GitHub's parallel-clone throttle (see Azure note).
  // Served paths keep the administration/... and networking/... prefixes.
  new DocSource({
    name: "windows-server",
    type: "git",
    url: "https://github.com/MicrosoftDocs/windowsserverdocs",
    format: "markdown",
    paths: [
      "WindowsServerDocs/administration/windows-commands",
      "WindowsServerDocs/administration/OpenSSH",
      "WindowsServerDocs/administration/performance-tuning",
      "WindowsServerDocs/networking",
    ],
    rootPath: "WindowsServerDocs",
  }),

  // ─── GCP API ─────────────────────────────────────────────────────
  //
  // GCP prose docs (cloud.google.com) have no llms.txt and no per-product
  // sitemap — the global sitemap-index covers 3.4M URLs across 180 child
  // sitemaps so it remains skipped.
  //
  // API reference: multi-spec OpenAPI from APIs-guru/openapi-directory.
  // Sparse-clones APIs/googleapis.com, converts the latest spec for each
  // core service to per-tag markdown (same pattern as aws-api).
  new DocSource({
    name: "gcp-api",
    type: "git",
    url: "https://github.com/APIs-guru/openapi-directory",
    format: "openapi",
    paths: ["APIs/googleapis.com"],
    rootPath: "APIs/googleapis.com",
    discovery: "openapi-dir",
    urlPattern:
      "^(run|storage|bigquery|container|pubsub|iam|cloudfunctions|sqladmin|compute|secretmanager|cloudbuild|cloudkms|logging|monitoring|spanner|firestore|artifactregistry)$",
  }),

  // ─── IETF RFC corpus ────────────────────────────────────────────
  //
  // All RFCs (plus BCP/FYI/IEN/STD subseries), ~10k plain-text files,
  // ~560MB. rsync is the RFC Editor's only sanctioned bulk channel (the
  // RFC-all tarball was retired); it is incremental, so daily refresh
  // transfers only new/changed RFCs against the work-dir cache.
  // RsyncIngestor fetches, TxtNormaliser converts .txt -> fenced .md.
  new DocSource({
    name: "ietf-rfc",
    type: "rsync",
    format: "txt",
    url: "rsync.rfc-editor.org::rfcs-text-only",
    tags: ["standards", "networking"],
    description: "IETF RFCs (full corpus, all series)",
  }),

  // ── Hardware security / MCU / fault injection ────────────────────
  //
  // Sources for the embedded-RE workflow: Nuvoton NuMicro MCUs,
  // PixArt optical mouse sensors + mouse-firmware RE, SWD debug
  // tooling, and voltage-glitching hardware. TRMs/datasheets are
  // PDF-only upstream (not mirrorable) - the sets below are the
  // markdown/HTML layers that ARE public. Research:
  // docs/research/raw/2026-11-01-nuvoton-pixart-faultier/.

  // NuSEC - Nuvoton's security system documentation (MkDocs):
  // secure boot, TF-M, Key Store, lifecycle, and fault-injection
  // countermeasures. The closest thing to a public Nuvoton security
  // TRM.
  new DocSource({
    name: "nuvoton-nusec",
    type: "git",
    url: "https://github.com/OpenNuvoton/NuSEC_System_Document",
    format: "markdown",
    paths: ["docs"],
    tags: ["hardware", "security"],
    description: "Nuvoton security system docs (secure boot, Key Store, FI countermeasures)",
  }),

  // M480 BSP checked-in Doxygen tree: driver-level peripheral API
  // reference for the M480 family (the M483SIDAE's chip family). The
  // only machine-mirrorable Nuvoton API doc - nuvoton.com TRMs and
  // datasheets are PDF-only. Doxygen pages carry heavy nav chrome;
  // tiny JS-driven search pages are dropped by HtmlNormaliser's
  // <1KB-and-<1% rule.
  new DocSource({
    name: "nuvoton-m480-bsp",
    type: "git",
    url: "https://github.com/OpenNuvoton/M480BSP",
    format: "html",
    paths: ["Document/html"],
    rootPath: "Document/html",
    tags: ["hardware"],
    description: "Nuvoton M480 BSP Doxygen driver API reference",
  }),

  // Nuvoton technical articles (CMS HTML, ~160 articles over 16
  // listing pages). toc depth 2 so the BFS also crawls the ?page=N
  // listing links; urlPattern keeps only the article pages out of the
  // doc set. Covers ISP programming, secure key storage, and
  // fault-injection countermeasure writeups.
  new DocSource({
    name: "nuvoton-tech-articles",
    type: "http",
    url: "https://www.nuvoton.com/support/technical-support/technical-articles/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://www.nuvoton.com/support/technical-support/technical-articles/",
    tocDepth: 2,
    urlPattern: "technical-articles/TSNuvotonTechBlog-",
    pageConcurrency: 6,
    tags: ["hardware", "security"],
    description: "Nuvoton technical articles (ISP, security, fault-injection countermeasures)",
  }),

  // OpenMouse mouse-protocol - community-documented HID config
  // protocol for gaming mice (Endgame Gear OP1 8K v2, XM2w, etc.),
  // built from captured feature-report traffic. AGPL-3.0.
  new DocSource({
    name: "openmouse-protocol",
    type: "git",
    url: "https://github.com/OpenMouse-Project/mouse-protocol",
    format: "markdown",
    paths: ["docs", "captures"],
    tags: ["hardware"],
    description: "OpenMouse gaming-mouse HID config protocol docs (per-device captures)",
  }),

  // OpenMouse docs site source - the "how to reverse-engineer a mouse
  // config protocol" methodology guides (add-a-device, register-and-
  // verify, write-a-driver). AGPL-3.0.
  new DocSource({
    name: "openmouse-docs",
    type: "git",
    url: "https://github.com/OpenMouse-Project/openmouse-docs",
    format: "mdx",
    paths: ["docs"],
    tags: ["hardware"],
    description: "OpenMouse docs: mouse config-protocol RE methodology",
  }),

  // Documentation-first wireless gaming-mouse firmware RE archive:
  // motion-pipeline / sensor-tuning / performance-mode analyses for
  // PAW3395- and PAW3950-based mice (VAXEE, NINJUTSO, CHAOS, CRDRAKO),
  // EN + zh-CN + zh-TW. No upstream license file - same ARR status as
  // vendor docs mirrored elsewhere; noted for takedown compliance.
  new DocSource({
    name: "mouse-fw-re",
    type: "git",
    url: "https://github.com/8e9nQxe/Wireless-mouse-firmware-reverse-engineering",
    format: "markdown",
    tags: ["hardware"],
    description: "Wireless gaming-mouse firmware RE analyses (PAW3395/PAW3950 mice)",
  }),

  // pyOCD user + API docs: GDB setup, probe support (CMSIS-DAP,
  // STLink, JLink), target bring-up, Python scripting API.
  new DocSource({
    name: "pyocd",
    type: "git",
    url: "https://github.com/pyocd/pyOCD",
    format: "markdown",
    paths: ["docs"],
    tags: ["hardware"],
    description: "pyOCD ARM Cortex-M debug probe docs",
  }),

  // probe-rs docs (Astro Starlight site source): SWD/JTAG debugging,
  // CMSIS-Pack flashing, RTT, GDB/DAP servers, probe support.
  new DocSource({
    name: "probe-rs",
    type: "git",
    url: "https://github.com/probe-rs/webpage",
    format: "mdx",
    paths: ["src/content/docs"],
    rootPath: "src/content/docs",
    tags: ["hardware"],
    description: "probe-rs embedded debug toolkit docs",
  }),

  // PicoGlitcher / findus fault-injection-library docs (MkDocs):
  // crowbar voltage-glitch parameter tuning, pulse shaping, Schmitt
  // triggers, multiplexing, genetic parameter search.
  new DocSource({
    name: "fault-injection-library",
    type: "git",
    url: "https://github.com/MKesenheimer/fault-injection-library",
    format: "markdown",
    paths: ["docs"],
    tags: ["hardware", "security"],
    description: "PicoGlitcher fault-injection library docs (voltage glitching)",
  }),

  // FaultyCat (Electronic Cats) firmware docs: EMFI + crowbar glitch
  // architecture, SWD/JTAG/I2C scanner internals, logic analyzer,
  // porting guide.
  new DocSource({
    name: "faultycat",
    type: "git",
    url: "https://github.com/ElectronicCats/faultycat-firmware",
    format: "markdown",
    paths: ["docs"],
    tags: ["hardware", "security"],
    description: "FaultyCat fault-injection tool firmware docs (EMFI + crowbar glitching)",
  }),

  // Hextree Faultier firmware repo. The hextree.io docs site is a
  // Next.js SPA (no per-page URLs, not mirrorable) and
  // faultier-python's docs are reStructuredText (no converter), so this
  // repo's README + TROUBLESHOOTING are the mirrorable Faultier docs.
  new DocSource({
    name: "hextree-faultier",
    type: "git",
    url: "https://github.com/hextreeio/faultier",
    format: "markdown",
    tags: ["hardware", "security"],
    description: "Hextree Faultier glitcher firmware docs (README + troubleshooting)",
  }),

  // ChipWhisperer docs (ReadTheDocs Sphinx HTML). The git source
  // tree is RST + Jupyter (no RST converter), so mirror the rendered
  // site instead: the /en/latest/ landing embeds the full global
  // toctree (~134 pages), scraped with toc depth 1. genindex/search
  // excluded via urlExclude.
  new DocSource({
    name: "chipwhisperer",
    type: "http",
    url: "https://chipwhisperer.readthedocs.io/en/latest/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://chipwhisperer.readthedocs.io/en/latest/",
    tocDepth: 1,
    urlExclude: "genindex|search\\.html",
    tags: ["hardware", "security"],
    description: "ChipWhisperer side-channel analysis + fault injection docs",
  }),

  // ── PCB design / fabrication (KiCad, Freerouting, JLCPCB, libhmk) ──
  //
  // Tooling for a KiCad 10 keyboard PCB. docs.kicad.org
  // and dev-docs.kicad.org answer `Accept: text/markdown` (verified
  // 2026-11-04); only dev-docs keeps a title in it, so the two
  // docs.kicad.org sources opt out of negotiation.

  // KiCad 10.0 user manuals. The kicad-doc repo has no 10.0 branch
  // (stable is cut from tags, e.g. 10.0.8, not on master) and its
  // AsciiDoc is not Antora-shaped, so mirror the rendered site: the
  // landing page links one single-page HTML manual per tool (9 pages;
  // pcbnew alone is ~735 KB of markdown - use docs_summary + offsets).
  new DocSource({
    name: "kicad",
    type: "http",
    url: "https://docs.kicad.org/10.0/en/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://docs.kicad.org/10.0/en/",
    urlPattern: "docs\\.kicad\\.org/10\\.0/en/[^/]+/[^/]+\\.html$",
    // The negotiated markdown drops the manual's H1 (index title would
    // read "Table of Contents"); the HTML path titles it from <title>.
    skipMarkdownNegotiation: true,
    tags: ["hardware", "pcb"],
    description: "KiCad 10.0 user manuals (schematic, PCB editor, kicad-cli, gerbview)",
  }),

  // KiCad developer docs (Hugo + AsciiDoc; negotiated markdown keeps a
  // frontmatter title, so it is used as-is): s-expression file formats
  // (.kicad_sch/.kicad_pcb/.kicad_mod/.kicad_sym), IPC API, build, code
  // policy. The root sitemap is an index with relative <loc>s; the
  // English child lists ~59 pages.
  new DocSource({
    name: "kicad-dev-docs",
    type: "http",
    url: "https://dev-docs.kicad.org/en/",
    format: "html",
    discovery: "sitemap",
    discoveryUrl: "https://dev-docs.kicad.org/en/sitemap.xml",
    urlPattern: "dev-docs\\.kicad\\.org/en/.+/index\\.html$",
    urlExclude: "/en/(tags|categories)/",
    tags: ["hardware", "pcb"],
    description: "KiCad developer docs: s-expression file formats, IPC API, build",
  }),

  // kicad-python (kipy), the IPC API client for the live KiCad GUI.
  // The repo's docs are Sphinx automodule stubs (content lives in
  // docstrings), so mirror the rendered API reference instead.
  new DocSource({
    name: "kicad-python",
    type: "http",
    url: "https://docs.kicad.org/kicad-python-main/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://docs.kicad.org/kicad-python-main/index.html",
    urlPattern: "kicad-python-main/[a-z_]+\\.html$",
    urlExclude: "(genindex|search|index)\\.html$",
    // Negotiated markdown keeps the Furo sidebar and has no H1; the HTML
    // path selects <article>.
    skipMarkdownNegotiation: true,
    tags: ["hardware", "pcb"],
    description: "kicad-python (kipy) IPC API reference: board, schematic, project",
  }),

  // Freerouting autorouter: CLI arguments, settings, scoring, API/MCP,
  // and a markdown copy of the Cadence SPECCTRA DSN reference.
  new DocSource({
    name: "freerouting",
    type: "git",
    url: "https://github.com/freerouting/freerouting",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
    tags: ["hardware", "pcb"],
    description: "Freerouting autorouter docs: CLI, settings, API, SPECCTRA DSN reference",
  }),

  // JLCPCB help center articles + capability tables (PCB, PCBA, flex):
  // Economic vs Standard PCBA limits, CPL/BOM rules, fees. Server-side
  // rendered; the English sitemap lists ~240 help articles. Changes
  // often; the daily build refreshes it. Gentle concurrency: a
  // commercial site, not a docs host.
  new DocSource({
    name: "jlcpcb",
    type: "http",
    url: "https://jlcpcb.com/",
    format: "html",
    discovery: "sitemap",
    discoveryUrl: "https://jlcpcb.com/sitemap-en.xml",
    urlPattern: "jlcpcb\\.com/(help/article/|capabilities/)",
    // Help articles: body in div.rich-preview-wrap; the catalog sidebar
    // sits inside the same <main>. Capability pages lack the class and
    // take the normal cascade.
    htmlContentClass: "rich-preview-wrap",
    // 4 drew HTTP 429s (retried fine) on the first full fetch 2026-11-04.
    pageConcurrency: 2,
    tags: ["hardware", "pcb"],
    description: "JLCPCB help center + PCB/PCBA manufacturing capabilities",
  }),

  // libhmk hall-effect keyboard firmware: README (build, porting, new
  // keyboard) + per-keyboard READMEs. Its keyboard.json schema and
  // command protocol live in code: see libhmk-src.
  new DocSource({
    name: "libhmk",
    type: "git",
    url: "https://github.com/peppapighs/libhmk",
    format: "markdown",
    tags: ["hardware", "pcb"],
    description: "libhmk hall-effect keyboard firmware docs (build, porting)",
  }),

  // libhmk headers (commands.h raw-HID protocol, keycodes, eeconfig,
  // hardware driver APIs) and the keyboard.json schema
  // (scripts/schema/keyboard.py), served as fenced text.
  new DocSource({
    name: "libhmk-src",
    type: "git",
    url: "https://github.com/peppapighs/libhmk",
    format: "txt",
    paths: ["include", "scripts/schema"],
    tags: ["hardware", "pcb"],
    description: "libhmk headers (command protocol, keycodes) + keyboard.json schema",
  }),

  // -- batch w23-cad (2026-11-07; insert this batch's entries below) --

  // ── CAD / geometry / meshing Python toolchain (2026-11-07) ──
  //
  // Keyboard CAD/PCB work pulls on several Python geometry
  // libraries. Their sources are Sphinx RST projects with no RST
  // converter (that worker builds it in parallel), so each is mirrored
  // from the rendered readthedocs/site HTML. The readthedocs
  // sphinx_rtd_theme has no <article>/<main> split - the content sits in
  // <div role="main" class="document"> - so htmlContentClass "document"
  // selects it (the sidebar, which carries the full toctree on every
  // page, lives in a sibling .wy-side-scroll div and must be dropped).

  // build123d (most-used): parametric CAD in Python (OCP/OpenCascade
  // bindings). The readthedocs landing sidebar lists the top-level
  // toctree; projection/ and sheet_metal/ sub-sections need the second
  // toc depth to reach their leaf pages.
  new DocSource({
    name: "build123d",
    type: "http",
    url: "https://build123d.readthedocs.io/en/latest/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://build123d.readthedocs.io/en/latest/",
    tocDepth: 2,
    urlPattern: "build123d\\.readthedocs\\.io/en/latest/",
    // ReadTheDocs answers Accept: text/markdown (clean fenced code); the
    // HTML fallback selects <div class="document">. Drop Sphinx artifacts.
    urlExclude: "(genindex|py-modindex|search)\\.html$|/_(static|modules|sources|downloads)/",
    htmlContentClass: "document",
    tags: ["hardware", "languages"],
    description: "build123d parametric CAD (Python): builders, assemblies, sheet metal, projection, API reference",
  }),

  // PyVista: the sitemap.xml is stale (every <loc> is /en/0.49.2/...,
  // which 404s), so crawl the toc; pydata-sphinx-theme quotes its hrefs
  // with single quotes (toc extractLinks accepts both). Only the user
  // guide and the plotting/core API: the full gallery is thousands of
  // pages.
  new DocSource({
    name: "pyvista",
    type: "http",
    url: "https://docs.pyvista.org/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://docs.pyvista.org/user-guide/index.html https://docs.pyvista.org/api/plotting/index.html https://docs.pyvista.org/api/core/index.html",
    // Depth 1: the three index pages already list every autosummary
    // page (~970); depth 2 re-crawls those and blew a 10-min deadline.
    tocDepth: 1,
    deadlineMs: 1_800_000,
    urlPattern: "docs\\.pyvista\\.org/(user-guide|api/(plotting|core))/",
    urlExclude: "(genindex|py-modindex|search)\\.html$|/_(static|modules|sources|downloads|images)/",
    tags: ["hardware", "languages"],
    description: "PyVista 3D plotting/meshing (Python): user guide, plotting and core API",
  }),

  // trimesh: mesh loading/repair/ray-casting/inertia. Sphinx site with
  // a flat toctree on the landing page (all ~126 pages listed at root;
  // <article> present so no htmlContentClass needed).
  new DocSource({
    name: "trimesh",
    type: "http",
    url: "https://trimesh.org/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://trimesh.org/",
    urlPattern: "trimesh\\.org/",
    urlExclude: "(genindex|search)\\.html",
    tags: ["hardware", "languages"],
    description: "trimesh mesh library: loading, repair, ray casting, inertia, voxels",
  }),

  // JLC3DP 3D-printing design guidelines + material pages (resins,
  // nylons, plastics, metals). Same Nuxt SSR platform as jlcpcb: the
  // English sitemap lists ~93 help articles, content in the
  // div.rich-preview-wrap class. Commercial site - gentle concurrency.
  new DocSource({
    name: "jlc3dp",
    type: "http",
    url: "https://jlc3dp.com/",
    format: "html",
    discovery: "sitemap",
    discoveryUrl: "https://jlc3dp.com/sitemap-en.xml",
    urlPattern: "jlc3dp\\.com/help/article/",
    htmlContentClass: "rich-preview-wrap",
    pageConcurrency: 2,
    tags: ["hardware", "pcb"],
    description: "JLC3DP 3D-printing design guidelines + material pages (resins, nylons, metals)",
  }),

  // OCP CAD Viewer: VS Code extension for build123d/CadQuery live CAD
  // viewing. Docs are the repo's README + CHANGELOG (mkdocs.yml points
  // at docs/*.md files that are not committed).
  new DocSource({
    name: "ocp-vscode",
    type: "git",
    url: "https://github.com/bernhard-42/vscode-ocp-cad-viewer",
    format: "markdown",
    tags: ["hardware", "pcb"],
    description: "OCP CAD Viewer VS Code extension docs (README + changelog)",
  }),

  // kicad-druid (Cimos/kicad-druid, MIT): KiCad custom design rules
  // (.kicad_dru) matching JLCPCB + PCBWay capabilities. Serves the
  // markdown docs (README, COMPARISON rule values, DESIGN rationale).
  // The .kicad_dru rule files themselves are generated from
  // capabilities/*.toml and would need "kicad_dru" added to
  // TXT_EXTENSIONS (GitIngestor.ts) to serve as txt - see open
  // decisions.
  new DocSource({
    name: "kicad-druid",
    type: "git",
    url: "https://github.com/Cimos/kicad-druid",
    format: "markdown",
    tags: ["hardware", "pcb"],
    description: "kicad-druid: JLCPCB/PCBWay KiCad custom design rules (README + rule values)",
  }),

  // kicad-druid rule files (.kicad_dru per fab and stackup) and the
  // capability tables they are generated from, served as fenced text.
  new DocSource({
    name: "kicad-druid-src",
    type: "git",
    url: "https://github.com/Cimos/kicad-druid",
    format: "txt",
    paths: ["Generic", "JLCPCB", "PCBWay", "capabilities"],
    tags: ["hardware", "pcb"],
    description: "kicad-druid .kicad_dru rule files (JLCPCB, PCBWay, generic) + capability TOML",
  }),

  // PCB tooling docs (docs-ssh#52). All git, markdown straight from the repos.
  // KiKit (MIT): panelization, fabrication export, CLI reference.
  new DocSource({
    name: "kikit",
    type: "git",
    url: "https://github.com/yaqwsx/KiKit",
    format: "markdown",
    paths: ["docs", "README.md"],
    tags: ["hardware", "pcb"],
    description: "KiKit: KiCad panelization and fabrication export docs",
  }),

  // KiBot (AGPL-3.0): KiCad automation (outputs, preflights, filters).
  new DocSource({
    name: "kibot",
    type: "git",
    url: "https://github.com/INTI-CMNB/KiBot",
    format: "markdown",
    paths: ["docs", "README.md"],
    tags: ["hardware", "pcb"],
    description: "KiBot: KiCad automation docs (outputs, preflights, configuration)",
  }),

  // kicad-jlcpcb-tools (MIT): JLCPCB part assignment, rotation/position
  // corrections and fabrication export plugin.
  new DocSource({
    name: "kicad-jlcpcb-tools",
    type: "git",
    url: "https://github.com/Bouni/kicad-jlcpcb-tools",
    format: "markdown",
    paths: ["README.md", "CORRECTIONS.md", "HOOKS.md", "docs"],
    tags: ["hardware", "pcb"],
    description: "kicad-jlcpcb-tools: JLCPCB parts, rotation corrections, hooks",
  }),

  // easyeda2kicad.py (AGPL-3.0): LCSC/EasyEDA symbol, footprint and 3D model import.
  new DocSource({
    name: "easyeda2kicad",
    type: "git",
    url: "https://github.com/uPesy/easyeda2kicad.py",
    format: "markdown",
    paths: ["README.md", "docs"],
    tags: ["hardware", "pcb"],
    description: "easyeda2kicad.py: LCSC/EasyEDA to KiCad converter docs",
  }),

  // KiCad Library Conventions (klc.kicad.org, GitLab kicad/libraries/klc,
  // CC-BY-SA/GPL): courtyard, pad and footprint rules. The live site is behind a
  // Cloudflare challenge (upstream-access.ts), so the Hugo AsciiDoc pages are
  // served from the repo as fenced text; klcPublicUrl() maps each back to its
  // klc.kicad.org page for [url].
  new DocSource({
    name: "klc",
    type: "git",
    url: "https://gitlab.com/kicad/libraries/klc",
    format: "txt",
    txtExtensions: ["adoc"],
    paths: ["content"],
    publicUrl: klcPublicUrl,
    tags: ["hardware", "pcb"],
    description: "KiCad Library Conventions: symbol, footprint and 3D model rules (AsciiDoc source)",
  }),

  // Raspberry Pi RP2040/RP2350 (docs-ssh#51). Free datasheets from
  // datasheets.raspberrypi.com (vendor-docs.ts rows), the SDK's Pico C/C++ SDK
  // manual included; the repo's AsciiDoc (Jekyll, not Antora) is served as fenced
  // text from the microcontrollers tree (pico-series, RP2040/RP2350 chips,
  // debug probe, C SDK, MicroPython).
  new DocSource({
    name: "raspberrypi-mcu",
    type: "http",
    url: "https://datasheets.raspberrypi.com/",
    format: "pdf",
    discovery: "pdf",
    ...vendorPdfFields("raspberrypi-mcu"),
    description: "Raspberry Pi RP2040 and RP2350 datasheets, hardware design guides, Pico C/C++ SDK manual",
    tags: ["hardware"],
  }),
  new DocSource({
    name: "raspberrypi-documentation",
    type: "git",
    url: "https://github.com/raspberrypi/documentation",
    format: "txt",
    txtExtensions: ["adoc"],
    paths: ["documentation/asciidoc/microcontrollers"],
    tags: ["hardware"],
    description: "raspberrypi/documentation microcontrollers tree (AsciiDoc source, CC-BY-SA): Pico series, RP2040/RP2350, Debug Probe, C SDK, MicroPython",
  }),
  new DocSource({
    name: "pico-sdk-src",
    type: "git",
    url: "https://github.com/raspberrypi/pico-sdk",
    format: "txt",
    txtExtensions: ["c", "h", "md"],
    paths: ["src/rp2_common", "src/common", "README.md"],
    tags: ["hardware"],
    description: "pico-sdk C source and headers (rp2_common hardware_*/pico_* libraries, common utilities)",
  }),

  // nRF Connect SDK / Zephyr radio and USB reference (docs-ssh#42): adjacent
  // to the nRF52 radio work (ESB, MPSL timeslots, radio test, Gazell, USB), not
  // shipped code. The NCS and Zephyr RST trees use many Sphinx extensions
  // (the rst converter is not attempted on them), so the subset is served as
  // fenced text: reStructuredText plus the ESB and radio_test C sources.
  // sdk-nrf and sdk-nrfxlib are Nordic-5-Clause (source redistribution allowed),
  // Zephyr is Apache-2.0. The Bluetooth Core Specification is not mirrored: SIG
  // downloads are click-through licensed (see docs-ssh#42).
  new DocSource({
    name: "ncs-radio",
    type: "git",
    url: "https://github.com/nrfconnect/sdk-nrf",
    format: "txt",
    txtExtensions: ["rst", "c", "h"],
    paths: [
      "doc/nrf/protocols/esb",
      "doc/nrf/protocols/gazell",
      "doc/nrf/libraries/mpsl",
      "doc/nrf/libraries/others/esb.rst",
      "doc/nrf/samples/esb.rst",
      "include/esb.h",
      "subsys/esb",
      "samples/esb",
      "samples/peripheral/radio_test",
    ],
    tags: ["hardware"],
    description: "nRF Connect SDK radio subset: ESB and Gazell protocol docs, MPSL library docs, ESB library and samples source, radio_test sample",
  }),
  new DocSource({
    name: "nrfxlib-mpsl",
    type: "git",
    url: "https://github.com/nrfconnect/sdk-nrfxlib",
    format: "txt",
    txtExtensions: ["rst", "h"],
    paths: ["mpsl"],
    tags: ["hardware"],
    description: "nrfxlib MPSL (multiprotocol service layer): timeslot, clock, radio notification, FEM, TX power docs and headers",
  }),
  new DocSource({
    name: "zephyr-hw-usb-ble",
    type: "git",
    url: "https://github.com/zephyrproject-rtos/zephyr",
    format: "txt",
    txtExtensions: ["rst"],
    paths: [
      "doc/hardware/peripherals",
      "doc/hardware/pinctrl",
      "doc/services/connectivity/usb",
      "doc/services/connectivity/bluetooth/bluetooth-arch.rst",
      "doc/services/connectivity/bluetooth/bluetooth-ctlr-arch.rst",
      "doc/services/connectivity/bluetooth/bluetooth-le-host.rst",
      "doc/services/connectivity/bluetooth/features.rst",
      "doc/services/connectivity/bluetooth/api/controller.rst",
      "doc/services/connectivity/bluetooth/api/hci_drivers.rst",
    ],
    tags: ["hardware"],
    description: "Zephyr docs subset: hardware peripherals, pinctrl, USB device/host stack, Bluetooth architecture and controller",
  }),

  // HPMicro (docs-ssh#51): hpm_sdk Sphinx docs (RST) and the Rust HAL.
  new DocSource({
    name: "hpm-sdk",
    type: "git",
    url: "https://github.com/hpmicro/hpm_sdk",
    format: "rst",
    paths: ["docs/en"],
    rootPath: "docs/en",
    tags: ["hardware"],
    description: "HPMicro hpm_sdk documentation (get started, CMake guide, API)",
  }),
  new DocSource({
    name: "hpm-hal-src",
    type: "git",
    url: "https://github.com/hpmicro/hpm-hal",
    format: "txt",
    txtExtensions: ["rs", "md"],
    paths: ["src", "examples", "README.md"],
    tags: ["hardware"],
    description: "hpm-hal Rust HAL source and examples for HPMicro RISC-V MCUs (HPM5300/6000)",
  }),

  // PlatformIO: embedded build system for the keyboard firmware.
  // docs.platformio.org redirects to docs.piolabs.com since 2026-12 (a
  // Docusaurus site with one sitemap, no llms.txt, HTML only). Keep every
  // non-hardware section (get-started, guides, CLI and platformio.ini
  // reference, resources) plus the ststm32 + nordicnrf52 platform pages
  // and the nrf52 boards (there is no at32/artery platform in the official
  // docs). The sitemap lists ~1.9k pages, 1.6k of them boards; this keeps
  // ~370.
  new DocSource({
    name: "platformio",
    type: "http",
    url: "https://docs.piolabs.com/",
    format: "html",
    discovery: "sitemap",
    discoveryUrl: "https://docs.piolabs.com/sitemap.xml",
    urlPattern: "docs\\.piolabs\\.com/((reference|guides|get-started|resources)(/|$)|hardware/platforms/(ststm32|nordicnrf52)$|hardware/boards/nordicnrf52/)",
    tags: ["hardware", "build-tools"],
    description: "PlatformIO userguide + platformio.ini reference + ststm32/nrf52 platforms and boards",
  }),

  // ezdxf: DXF read/write library (readthedocs sphinx_rtd_theme). The
  // landing sidebar lists the full toctree (~172 pages, one level of
  // subdirs) so a single toc depth reaches everything.
  new DocSource({
    name: "ezdxf",
    type: "http",
    url: "https://ezdxf.readthedocs.io/en/stable/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://ezdxf.readthedocs.io/en/stable/",
    urlPattern: "ezdxf\\.readthedocs\\.io/en/stable/",
    urlExclude: "(genindex|py-modindex|search)\\.html$|/_(static|modules|sources|downloads)/",
    htmlContentClass: "document",
    tags: ["hardware", "languages"],
    description: "ezdxf DXF read/write library: tutorials, addons, entity/render APIs",
  }),

  // scikit-rf: RF/microwave engineering (readthedocs, Shibuya theme since
  // upstream's 2026-11-15 docs redesign). The landing page became a survey
  // page linking 22 pages (was the full ~45-page sidebar toctree under
  // sphinx_rtd_theme), so discovery also reads the tutorials, API and
  // examples index pages. Shibuya content sits in <article>, so the
  // cascade needs no htmlContentClass (rtd's "document" class is gone).
  // skipMarkdownNegotiation: readthedocs' negotiated markdown carries the
  // whole Shibuya sidebar (~75 lines before the H1 on api/network); the
  // HTML path converts only <article>.
  new DocSource({
    name: "scikit-rf",
    type: "http",
    url: "https://scikit-rf.readthedocs.io/en/latest/",
    format: "html",
    discovery: "toc",
    discoveryUrl:
      "https://scikit-rf.readthedocs.io/en/latest/ https://scikit-rf.readthedocs.io/en/latest/tutorials/index.html https://scikit-rf.readthedocs.io/en/latest/api/index.html https://scikit-rf.readthedocs.io/en/latest/examples/index.html",
    urlPattern: "scikit-rf\\.readthedocs\\.io/en/latest/",
    urlExclude: "(genindex|py-modindex|search)\\.html$|/_(static|modules|sources|downloads)/",
    skipMarkdownNegotiation: true,
    tags: ["hardware", "languages"],
    description: "scikit-rf RF engineering: tutorials, network/VNA/calibration APIs",
  }),

  // -- end batch w23-cad --

  // -- batch w24-batch1 (2026-11-07; insert this batch's entries below) --

  // ─── Claude Code ──────────────────────────────────────────────────

  // Mintlify llms-full.txt with `# Title` + `Source:` per page (~231
  // pages), split by splitSourceLineStyle.
  new DocSource({
    name: "claude-code",
    type: "http",
    url: "https://code.claude.com/docs/en",
    format: "markdown",
    discovery: "llms-full",
    discoveryUrl: "https://code.claude.com/docs/llms-full.txt",
  }),

  // ─── Frigate ──────────────────────────────────────────────────

  // Docusaurus md docs from the main frigate repo.
  new DocSource({
    name: "frigate",
    type: "git",
    url: "https://github.com/blakeblackshear/frigate",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs/docs",
  }),

  // ─── Jellyfin API ─────────────────────────────────────────────

  // OpenAPI 3.0 JSON, auto-generated from the Jellyfin server.
  new DocSource({
    name: "jellyfin-api",
    type: "http",
    url: "https://api.jellyfin.org/",
    format: "openapi",
    discovery: "openapi",
    discoveryUrl:
      "https://api.jellyfin.org/openapi/jellyfin-openapi-stable.json",
  }),

  // ─── Vector ──────────────────────────────────────────────────

  // Hugo md docs from the vectordotdev/vector repo (214 pages). The
  // component pages under reference/configuration/{sources,sinks,
  // transforms}/ are shells (frontmatter + a CUE shortcode); their
  // content is vector-reference below.
  new DocSource({
    name: "vector",
    type: "git",
    url: "https://github.com/vectordotdev/vector",
    format: "markdown",
    paths: ["website/content/en/docs"],
    rootPath: "website/content/en/docs",
  }),

  // The component reference those shells render: per-component CUE
  // (options, defaults, enums, descriptions; generated/*.cue is the
  // option schema), served as fenced text.
  new DocSource({
    name: "vector-reference",
    type: "git",
    url: "https://github.com/vectordotdev/vector",
    format: "txt",
    paths: ["website/cue/reference/components"],
    rootPath: "website/cue/reference/components",
  }),

  // ─── QMK ─────────────────────────────────────────────────────

  // QMK Firmware docs/ directory (md, some with frontmatter).
  new DocSource({
    name: "qmk",
    type: "git",
    url: "https://github.com/qmk/qmk_firmware",
    format: "markdown",
    paths: ["docs"],
    rootPath: "docs",
  }),

  // ─── PID Codes ───────────────────────────────────────────────

  // Jekyll md; keep the per-PID pages under 1209/, drop site chrome.
  new DocSource({
    name: "pid-codes",
    type: "git",
    url: "https://github.com/pidcodes/pidcodes.github.com",
    format: "markdown",
    paths: ["1209"],
    rootPath: "1209",
  }),

  // ─── Ghidra ──────────────────────────────────────────────────

  // JavaHelp topics as checked-in .htm (Doxygen-style, ~137 files).
  // GhidraDocs md also included for the few human-written .md pages.
  new DocSource({
    name: "ghidra",
    type: "git",
    url: "https://github.com/NationalSecurityAgency/ghidra",
    format: "html",
    paths: [
      "GhidraDocs",
      "Ghidra/Features/Base/src/main/help/help/topics",
      "Ghidra/Features/BytePatterns/src/main/help/help/topics",
      "Ghidra/Features/ByteViewer/src/main/help/help/topics",
      "Ghidra/Features/Decompiler/src/main/help/help/topics",
      "Ghidra/Features/FunctionGraph/src/main/help/help/topics",
      "Ghidra/Features/GhidraGo/src/main/help/help/topics",
      "Ghidra/Features/GraphFunctionCalls/src/main/help/help/topics",
      "Ghidra/Features/GraphServices/src/main/help/help/topics",
      "Ghidra/Features/PDB/src/main/help/help/topics",
      "Ghidra/Features/ProgramDiff/src/main/help/help/topics",
      "Ghidra/Features/Sarif/src/main/help/help/topics",
      "Ghidra/Features/VersionTracking/src/main/help/help/topics",
    ],
    rootPath: "GhidraDocs",
  }),

  // ─── Discord API ─────────────────────────────────────────────

  // Mintlify MDX docs from the discord-api-docs repo; content
  // lives under developers/, not docs/.
  new DocSource({
    name: "discord-api",
    type: "git",
    url: "https://github.com/discord/discord-api-docs",
    format: "mdx",
    paths: ["developers"],
    rootPath: "developers",
  }),

  // -- end batch w24-batch1 --

  // -- batch w25-win32 (2026-11-07; insert this batch's entries below) --

  // Win32 API reference: device installation (setupapi/cfgmgr32), Core Audio
  // (WASAPI/endpoint/session/topology), WinUSB, registry, services, PDH
  // performance counters, system info, process threads, power management,
  // device notifications, and winuser (display config + windowing + raw input).
  // HID user-mode functions (HidD_*/HidP_*) are NOT in this repo - they live
  // in windows-driver-docs-ddi (WDK DDI set, callable from user mode).
  // Subset of sdk-api-src/content/ - the full repo has 53,900 files.
  new DocSource({
    name: "win32-api",
    type: "git",
    url: "https://github.com/MicrosoftDocs/sdk-api",
    format: "markdown",
    publicUrl: win32ApiPublicUrl,
    paths: [
      "sdk-api-src/content/setupapi",
      "sdk-api-src/content/cfgmgr32",
      "sdk-api-src/content/winusb",
      "sdk-api-src/content/winusbio",
      "sdk-api-src/content/winreg",
      "sdk-api-src/content/winsvc",
      "sdk-api-src/content/pdh",
      "sdk-api-src/content/audioclient",
      "sdk-api-src/content/audiopolicy",
      "sdk-api-src/content/mmdeviceapi",
      "sdk-api-src/content/endpointvolume",
      "sdk-api-src/content/audiosessiontypes",
      "sdk-api-src/content/devicetopology",
      "sdk-api-src/content/sysinfoapi",
      "sdk-api-src/content/processthreadsapi",
      "sdk-api-src/content/winternl",
      "sdk-api-src/content/powerbase",
      "sdk-api-src/content/powersetting",
      "sdk-api-src/content/dbt",
      "sdk-api-src/content/winuser",
    ],
    rootPath: "sdk-api-src/content",
  }),

  // Win32 conceptual docs: WASAPI architecture, service control manager,
  // system information (registry, handles, time), performance counters
  // design guide, HID concepts, raw input, and device I/O.
  new DocSource({
    name: "win32-docs",
    type: "git",
    url: "https://github.com/MicrosoftDocs/win32",
    format: "markdown",
    publicUrl: win32DocsPublicUrl,
    paths: [
      "desktop-src/CoreAudio",
      "desktop-src/Services",
      "desktop-src/SysInfo",
      "desktop-src/PerfCtrs",
      "desktop-src/hidpi",
      "desktop-src/inputdev",
      "desktop-src/DevIO",
    ],
    rootPath: "desktop-src",
  }),

  // Windows driver docs: WDM audio architecture (miniport, port class,
  // APO, USB/Bluetooth audio) and HID transport, minidrivers, collections.
  new DocSource({
    name: "windows-drivers",
    type: "git",
    url: "https://github.com/MicrosoftDocs/windows-driver-docs",
    format: "markdown",
    publicUrl: windowsDriversPublicUrl,
    paths: [
      "windows-driver-docs-pr/audio",
      "windows-driver-docs-pr/hid",
    ],
    rootPath: "windows-driver-docs-pr",
  }),

  // Windows Driver DDI reference: HID function refs (HidD_*, HidP_*),
  // HID class driver IOCTLs, HID miniport interfaces, and ACX audio
  // class extensions. Fills the sdk-api gap - HidD_*/HidP_* pages are
  // WDK DDI, not Win32 SDK, but callable from user mode via hidsdi.h.
  new DocSource({
    name: "windows-ddi",
    type: "git",
    url: "https://github.com/MicrosoftDocs/windows-driver-docs-ddi",
    format: "markdown",
    publicUrl: windowsDdiPublicUrl,
    paths: [
      "wdk-ddi-src/content/hidsdi",
      "wdk-ddi-src/content/hidpi",
      "wdk-ddi-src/content/hidclass",
      "wdk-ddi-src/content/hidport",
      "wdk-ddi-src/content/acxelements",
    ],
    rootPath: "wdk-ddi-src/content",
  }),

  // -- end batch w25-win32 --

  // -- batch w26-batch2 (2026-11-07; insert this batch's entries below) --


  // Immich -- Docusaurus MDX from immich-app/immich (AGPL-3.0). ~253 pgs.
  // Docusaurus import partials resolved; JSX imports stripped.
  new DocSource({
    name: "immich",
    url: "https://github.com/immich-app/immich",
    type: "git",
    format: "mdx",
    paths: ["docs/docs"],
    rootPath: "docs/docs",
    resolveDocusaurusImports: true,
  }),

  // darktable -- Hugo markdown from darktable-org/dtdocs (GPL-3.0).
  // ~300-400 pgs. Multilingual; ingest English only via content/en/.
  new DocSource({
    name: "darktable",
    type: "git",
    url: "https://github.com/darktable-org/dtdocs",
    format: "markdown",
    paths: ["content"],
    rootPath: "content",
  }),

  // Anthropic -- llms-full.txt (50 MB, 886 English pgs).
  // Each page: "## title" then YAML frontmatter with url:.
  // Frontmatter splitter leaves trailing ## headings; cosmetic.
  new DocSource({
    name: "anthropic",
    type: "http",
    url: "https://platform.claude.com/docs",
    format: "markdown",
    discovery: "llms-full",
    discoveryUrl: "https://platform.claude.com/llms-full.txt",
  }),

  // OpenAI -- llms-full.txt (~5.7 MB, 667 pgs). Plain-heading split.
  new DocSource({
    name: "openai",
    type: "http",
    url: "https://developers.openai.com/api/docs",
    format: "markdown",
    discovery: "llms-full",
    discoveryUrl: "https://developers.openai.com/api/docs/llms-full.txt",
  }),

  // OpenAI API -- raw openapi.json from openai/openai-openapi (MIT).
  // Use HTTP discovery (openapi-dir expects per-service directories).
  new DocSource({
    name: "openai-api",
    type: "http",
    url: "https://github.com/openai/openai-openapi",
    format: "openapi",
    discovery: "openapi",
    discoveryUrl: "https://raw.githubusercontent.com/openai/openai-openapi/main/openapi.json",
  }),

  // Open WebUI -- llms-full.txt (~4.4 MB, 431 pgs). Mintlify Source:.
  new DocSource({
    name: "open-webui",
    type: "http",
    url: "https://docs.openwebui.com",
    format: "markdown",
    discovery: "llms-full",
    discoveryUrl: "https://docs.openwebui.com/llms-full.txt",
  }),

  // llama.cpp -- git markdown from ggml-org/llama.cpp (MIT). docs/ +
  // tools/server/README.md for server API flags.
  new DocSource({
    name: "llama-cpp",
    type: "git",
    url: "https://github.com/ggml-org/llama.cpp",
    format: "markdown",
    // tools/server holds the server README (flags, HTTP API); the dir's
    // other .md is README-dev. Its paths keep the tools/server/ prefix.
    paths: ["docs", "tools/server"],
    rootPath: "docs",
  }),

  // Atuin -- MkDocs markdown from atuinsh/atuin (MIT). 53 pgs.
  new DocSource({
    name: "atuin",
    type: "git",
    url: "https://github.com/atuinsh/atuin",
    format: "markdown",
    paths: ["docs/docs"],
    rootPath: "docs/docs",
  }),

  // Huma -- Docusaurus markdown from danielgtaylor/huma (MIT). 43 pgs.
  new DocSource({
    name: "huma",
    type: "git",
    url: "https://github.com/danielgtaylor/huma",
    format: "markdown",
    paths: ["docs/docs"],
    rootPath: "docs/docs",
  }),

  // Vikunja -- Astro MDX from go-vikunja/website (AGPL-3.0).
  new DocSource({
    name: "vikunja",
    type: "git",
    url: "https://github.com/go-vikunja/website",
    format: "mdx",
    paths: ["src/content/docs"],
    rootPath: "src/content/docs",
  }),

  // Vikunja API -- Swagger 2.0 JSON from public demo. Live-only.
  new DocSource({
    name: "vikunja-api",
    type: "http",
    url: "https://try.vikunja.io",
    format: "openapi",
    discovery: "openapi",
    discoveryUrl: "https://try.vikunja.io/api/v1/docs.json",
  }),

  // -- end batch w26-batch2 --

  // -- batch w27-svd (2026-11-07; insert this batch's entries below) --

  // CMSIS-SVD register maps, converted to per-peripheral markdown by
  // svd-converter.ts (one .svd → index.md + one page per peripheral).
  // `format: "svd"` tells GitIngestor to walk the checked-out `.svd`
  // file(s) through the converter; `paths` is a single .svd file (cone
  // sparse-checkout handles lone files) or a directory of them.

  // Nordic nRF52840 register map (BSD-3-Clause, licenseText in the SVD).
  new DocSource({
    name: "nordic-nrf52840",
    type: "git",
    url: "https://github.com/NordicSemiconductor/nrfx",
    format: "svd",
    paths: ["bsp/stable/mdk/nrf52/nrf52840/nrf52840.svd"],
    tags: ["hardware"],
    description: "Nordic nRF52840 CMSIS-SVD register map (peripheral, register and field descriptions)",
  }),

  // Nordic nRF52820 register map (BSD-3-Clause).
  new DocSource({
    name: "nordic-nrf52820",
    type: "git",
    url: "https://github.com/NordicSemiconductor/nrfx",
    format: "svd",
    paths: ["bsp/stable/mdk/nrf52/nrf52820/nrf52820.svd"],
    tags: ["hardware"],
    description: "Nordic nRF52820 CMSIS-SVD register map (peripheral, register and field descriptions)",
  }),

  // STM32 register maps: ST's SVDs as mirrored (Apache-2.0, line endings
  // normalised) by modm-io/cmsis-svd-stm32. st.com itself is blocked for the
  // fetcher (upstream-access.ts), and ST's site terms forbid redistributing
  // its PDFs, so register lookups come from here. Parts:
  // H7R/H7S, N657 and F723, plus the usual QMK keyboard MCUs (F072 = F0x2,
  // F103, F303, F401, F405, F407, F411, F446).
  new DocSource({
    name: "stm32-svd",
    type: "git",
    url: "https://github.com/modm-io/cmsis-svd-stm32",
    format: "svd",
    paths: [
      "stm32h7rs/STM32H7R.svd",
      "stm32h7rs/STM32H7S.svd",
      "stm32n6/STM32N657.svd",
      "stm32f7/STM32F723.svd",
      "stm32f0/STM32F0x2.svd",
      "stm32f1/STM32F103.svd",
      "stm32f3/STM32F303.svd",
      "stm32f4/STM32F401.svd",
      "stm32f4/STM32F405.svd",
      "stm32f4/STM32F407.svd",
      "stm32f4/STM32F411.svd",
      "stm32f4/STM32F446.svd",
    ],
    tags: ["hardware"],
    description:
      "STM32 CMSIS-SVD register maps (H7R/H7S, N657, F723, F072, F103, F303, F401, F405, F407, F411, F446): peripheral, register and field descriptions",
  }),

  // Artery AT32F405 register map (BSD-3-Clause, repo license).
  new DocSource({
    name: "artery-at32f405",
    type: "git",
    url: "https://github.com/ArteryTek/at32f402_405_firmware_library",
    format: "svd",
    paths: ["project/at_start_f405/templates/at32_ide/SVD/AT32F405xx_v2.svd"],
    tags: ["hardware"],
    description: "Artery AT32F405 CMSIS-SVD register map",
  }),

  // -- end batch w27-svd --

  // -- batch w28-pdf (2026-11-07; insert this batch's entries below) --

  // WCH CH32FV2x_V3x Reference Manual (English) + CH32V30x Datasheet
  // (English). The RM is committed in wuxx/nanoCH32V203; the datasheet is
  // from a third-party mirror (arvidtek.com). wch-ic.com and wch.cn download
  // pages are JS SPAs with no direct PDF URLs. WCH permits redistribution
  // of datasheets for implementation purposes; no explicit licence found.
  new DocSource({
    name: "wch-ch32v30x",
    type: "http",
    url: "https://github.com/wuxx/nanoCH32V203",
    format: "pdf",
    discovery: "pdf",
    ...vendorPdfFields("wch-ch32v30x"),
    description: "WCH CH32FV2x_V3x Reference Manual + CH32V30x Datasheet (English)",
    tags: ["hardware"],
  }),

  // USB-IF HID Usage Tables 1.5 + Device Class Definition for HID 1.11.
  // Direct PDF links from usb.org/document-library. Publicly available;
  // USB-IF permits redistribution of specifications for implementation.
  new DocSource({
    name: "usb-hid-usage-tables",
    type: "http",
    url: "https://www.usb.org/",
    format: "pdf",
    discovery: "pdf",
    ...vendorPdfFields("usb-hid-usage-tables"),
    description: "USB-IF HID Usage Tables + HID Device Class Definition",
    tags: ["hardware", "standards"],
  }),

  // USB 2.0 specification and the ECNs that change the core behaviour (docs-ssh#46).
  // usb.org ships them as one zip; vendor-docs.ts rows name members (pdf-zip.ts).
  new DocSource({
    name: "usb-20-spec",
    type: "http",
    url: "https://www.usb.org/",
    format: "pdf",
    discovery: "pdf",
    ...vendorPdfFields("usb-20-spec"),
    description: "USB 2.0 specification and core ECNs (USB-IF)",
    tags: ["hardware", "standards"],
  }),

  // USB host-side and capture tooling docs (docs-ssh#46).
  new DocSource({
    name: "linux-usb-hid",
    type: "http",
    url: "https://docs.kernel.org/",
    format: "html",
    discovery: "toc",
    discoveryUrl:
      "https://docs.kernel.org/hid/index.html https://docs.kernel.org/usb/index.html https://docs.kernel.org/driver-api/usb/index.html https://docs.kernel.org/input/index.html",
    urlPattern: "docs\\.kernel\\.org/(hid|usb|driver-api/usb|input)/",
    urlExclude: "(genindex|search\\.html|_static/|_sources/|#)",
    tags: ["hardware", "standards"],
    description: "Linux kernel docs: hid, usb (usbfs, gadget), driver-api/usb, input subsystem",
  }),
  new DocSource({
    name: "tinyusb-docs",
    type: "git",
    url: "https://github.com/hathach/tinyusb",
    format: "rst",
    paths: ["docs"],
    rootPath: "docs",
    tags: ["hardware", "standards"],
    description: "TinyUSB documentation: getting started, integration, porting, device/host reference",
  }),
  new DocSource({
    name: "hid-spec",
    type: "http",
    url: "https://hid.spec.whatwg.org/",
    format: "html",
    discovery: "none",
    urls: ["https://hid.spec.whatwg.org/", "https://usb.spec.whatwg.org/"],
    tags: ["hardware", "standards"],
    description: "WebHID (WICG) and WebUSB specifications",
  }),
  new DocSource({
    name: "libusb-api",
    type: "http",
    url: "https://libusb.sourceforge.io/api-1.0/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://libusb.sourceforge.io/api-1.0/index.html",
    urlPattern: "libusb\\.sourceforge\\.io/api-1\\.0/[^/]+\\.html$",
    tags: ["hardware", "standards"],
    description: "libusb 1.0 API reference",
  }),
  new DocSource({
    name: "hidapi-src",
    type: "git",
    url: "https://github.com/libusb/hidapi",
    format: "txt",
    txtExtensions: ["h", "md"],
    paths: ["hidapi", "README.md"],
    tags: ["hardware", "standards"],
    description: "hidapi header and README: hid_open, feature reports, report descriptors",
  }),
  new DocSource({
    name: "usbipd-win-wiki",
    type: "git",
    url: "https://github.com/dorssel/usbipd-win.wiki.git",
    format: "markdown",
    paths: ["."],
    tags: ["hardware", "cli-tools"],
    description: "usbipd-win wiki: attach USB devices to WSL, auto-attach, troubleshooting",
  }),
  new DocSource({
    name: "usbpcap",
    type: "http",
    url: "https://desowin.org/usbpcap/",
    format: "html",
    discovery: "toc",
    discoveryUrl: "https://desowin.org/usbpcap/index.html",
    urlPattern: "desowin\\.org/usbpcap/[^/]+\\.html$",
    urlExclude: "(donors|thankyou|videos)\\.html$",
    tags: ["hardware", "cli-tools"],
    description: "USBPcap site: capture format, buffer, limitations, block diagram, dissectors",
  }),
  new DocSource({
    name: "wireshark-usb-wiki",
    type: "git",
    url: "https://gitlab.com/wireshark/wireshark.wiki.git",
    format: "markdown",
    paths: ["USB.md", "CaptureSetup/USB.md", "USB-PTP.md"],
    tags: ["hardware", "cli-tools"],
    description: "Wireshark wiki USB pages: capture setup, dissector notes",
  }),

  // Artery AT32F405 Datasheet + Reference Manual + OTGHS Application Note + Errata Sheet
  // (the Chinese RM duplicates the English one and is left out). PDF list in
  // vendor-docs.ts (DS V2.03 + RM V2.02 since 2026-11-22, the newest English
  // revisions that day; arterychip.com is Artery's current download host).
  // AN0034 (USB ESD) and AN0290 (magnetic keyboard) do
  // not exist in English on arterytek.com or arterychip.com as of 2026-11-08.
  new DocSource({
    name: "at32f405",
    type: "http",
    url: "https://www.arterytek.com/",
    format: "pdf",
    discovery: "pdf",
    ...vendorPdfFields("at32f405"),
    description: "Artery AT32F405 Datasheet + Reference Manual + OTGHS Application Note + Errata Sheet",
    tags: ["hardware"],
    userAgent: BROWSER_UA,
  }),

  // Component datasheets cited in the owner's hardware repos (docs-ssh#63,
  // 2026-12-01), one source per part family, many vendors each. Rows and
  // per-document provenance: vendor-docs.ts; hosts that block us:
  // upstream-access.ts. Free public vendor downloads only (no login, no
  // NDA; PixArt sensors and a TDK sheet stamped CONFIDENTIAL left out). ST,
  // Nordic, Nuvoton, RP and HPMicro SDK docs have their own cards
  // (docs-ssh#53, #41, #50, #51). A failing PDF is skipped (HttpIngestor),
  // so one slow vendor host does not drop the family.
  new DocSource({
    name: "sensor-datasheets",
    type: "http",
    url: "https://www.ti.com/sensors/magnetic-sensors/overview.html",
    format: "pdf",
    discovery: "pdf",
    ...vendorPdfFields("sensor-datasheets"),
    // 7.3 min of the 10-min default in build 369 (archive.org 429 retries).
    deadlineMs: 1_200_000,
    description:
      "Sensor datasheets: linear Hall and TMR (TI DRV5055/5056/TMAG5123, MagnTek MT910x, Honeywell SS49E, Allegro A1304, Semiment SC4xxx, Hallwee, MultiDimension, GoChip, TDK TAS), optical (Vishay TCST, TI OPT3004), touch (Azoteq IQS318)",
    tags: ["hardware"],
  }),
  new DocSource({
    name: "analog-ic-datasheets",
    type: "http",
    url: "https://www.ti.com/data-converters/overview.html",
    format: "pdf",
    discovery: "pdf",
    ...vendorPdfFields("analog-ic-datasheets"),
    description:
      "Analog IC datasheets and app notes: SAR ADCs (TI ADS79xx/ADS8xxx/ADS131M, ADI AD7606/LTC2358, MCP3208), analog muxes and switches (TMUX, CD74HC4067, 74HC4051), references (REF50xx), op-amps/comparators, DACs, current and power monitors",
    tags: ["hardware"],
  }),
  new DocSource({
    name: "interface-ic-datasheets",
    type: "http",
    url: "https://www.ti.com/interface/overview.html",
    format: "pdf",
    discovery: "pdf",
    ...vendorPdfFields("interface-ic-datasheets"),
    description:
      "Interface IC datasheets and app notes: USB PHYs (USB3320/USB334x, ULPI/UTMI specs), USB switches (FSUSB42, PI3USB102, TS3USB221, SGM7227, NX3DV221), ESD/TVS, USB layout guidelines, optocouplers, LED drivers, SPI flash, chip antennas and RF layout",
    tags: ["hardware"],
  }),
  new DocSource({
    name: "power-ic-datasheets",
    type: "http",
    url: "https://www.ti.com/power-management/overview.html",
    format: "pdf",
    discovery: "pdf",
    ...vendorPdfFields("power-ic-datasheets"),
    // 62 PDFs fetched one at a time, several via archive.org 429 retry
    // chains: 9.5 min in build 369 and past the 10-min default in build 375
    // (a toppwr.com PDF hung through two 2-min timeouts), which dropped the
    // source from the gate.
    deadlineMs: 1_500_000,
    description:
      "Power IC datasheets and app notes: LDOs (TPS7A47, TLV757P, XC6206), bucks (TPS6291x), load switches and eFuses (TPS22810, TPS2553), chargers and fuel gauges (BQ25628, BQ27427, MAX17048), MOSFETs, power inductors (Coilcraft XGL, Bourns, Murata) and layout/EMI notes",
    tags: ["hardware"],
  }),
  new DocSource({
    name: "mcu-datasheets",
    type: "http",
    url: "https://www.nxp.com/products/processors-and-microcontrollers:MICROCONTROLLERS",
    format: "pdf",
    discovery: "pdf",
    ...vendorPdfFields("mcu-datasheets"),
    description:
      "MCU datasheets, errata and manuals beyond the per-family sources: NXP LPC55S6x/LPC546xx/MCX N/i.MX RT10xx, Microchip SAM E70/PIC32MZ, Infineon XMC7200/XMC4700, Artery AT32F435/F408, Geehy APM32F4, GigaDevice GD32F527/H737, WCH CH32H417, HPMicro HPM5300, Espressif ESP32-P4, ADI MAX32690, Nations N32H482",
    tags: ["hardware"],
  }),

  // -- end batch w28-pdf --

  // -- batch w17-rst (2026-11-07; insert this batch's entries below) --
  new DocSource({
    name: "suricata",
    type: "git",
    format: "rst",
    url: "https://github.com/OISF/suricata.git",
    paths: ["doc/userguide"],
    rootPath: "doc/userguide",
    tags: ["firewall", "networking"],
    description: "Suricata IDS/IPS user guide - rules, configuration, Lua scripting, performance",
  }),
  new DocSource({
    name: "mpv",
    type: "git",
    format: "rst",
    url: "https://github.com/mpv-player/mpv.git",
    paths: ["DOCS/man"],
    rootPath: "DOCS/man",
    tags: ["cli-tools"],
    description: "mpv media player manual - options, input.conf, Lua/JavaScript/IPC scripting",
  }),
  new DocSource({
    name: "faultier-python",
    type: "git",
    format: "rst",
    url: "https://github.com/hextreeio/faultier-python.git",
    paths: ["docs"],
    rootPath: "docs",
    tags: ["hardware", "security"],
    description: "Faultier fault-injection tool Python API and CLI documentation",
  }),
  new DocSource({
    name: "greatfet",
    type: "git",
    format: "rst",
    url: "https://github.com/greatscottgadgets/greatfet.git",
    paths: ["docs/source"],
    rootPath: "docs/source",
    tags: ["hardware", "security"],
    description: "GreatFET USB hardware hacking tool - board naming, APIs, logic analyser, I2C",
  }),
  // -- end batch w17-rst --

  // ── Great Scott Gadgets Cynthion USB analyser ──
  //
  // Everything GSG publishes for Cynthion: the docs (cynthion, luna,
  // luna-soc, facedancer, packetry, all rst), the code as fenced text
  // (gateware, host tools, Rust firmware, Packetry decoder, the SAMD11
  // Apollo debug controller and Saturn-V bootloader, test software), the
  // moondancer SoC register map, and Amaranth, the HDL the gateware is
  // written in. GSG repos are BSD-3-Clause except saturn-v (MIT/Apache-2.0)
  // and Amaranth (BSD-2-Clause). Left out of the GSG org (2026-11-24):
  // cynthion-hardware and tycho (KiCad files, the schematic PDF ships only
  // in the release zip), luna-boards (other vendors' FPGA boards),
  // cynthion-analyzer (an integration Makefile), luna-analyzer-capture
  // (superseded by Packetry). The Crowd Supply campaign updates sit behind
  // a Cloudflare challenge and are reposted on the GSG blog feed below.
  new DocSource({
    name: "cynthion",
    type: "git",
    format: "rst",
    url: "https://github.com/greatscottgadgets/cynthion.git",
    paths: ["docs/source"],
    rootPath: "docs/source",
    tags: ["hardware", "security"],
    description: "Cynthion USB 2.0 analyser/test tool - getting started, Packetry, Facedancer, USB proxy, hardware, gateware tutorials",
  }),
  // Whole code tree minus the generated moondancer PAC (served as SVD by
  // cynthion-moondancer-svd). Paths keep the repo layout.
  new DocSource({
    name: "cynthion-src",
    type: "git",
    format: "txt",
    url: "https://github.com/greatscottgadgets/cynthion.git",
    paths: [
      "cynthion/python/src",
      "cynthion/python/examples",
      "cynthion/python/README.md",
      "firmware/moondancer",
      "firmware/smolusb",
      "firmware/libgreat",
      "firmware/lunasoc-hal",
      "firmware/ladybug",
      "shared",
      "BUILD.md",
    ],
    txtExtensions: ["rs", "md"],
    tags: ["hardware", "security"],
    description: "Cynthion source: Amaranth gateware (USB analyzer capture FSM, event codes, vendor requests, facedancer SoC, board platform, Pmod pins), host CLI, moondancer Rust firmware, smolusb",
  }),
  new DocSource({
    name: "cynthion-moondancer-svd",
    type: "git",
    url: "https://github.com/greatscottgadgets/cynthion.git",
    format: "svd",
    paths: ["firmware/moondancer-pac/svd/moondancer.svd"],
    tags: ["hardware"],
    description: "Cynthion moondancer SoC CMSIS-SVD register map (eptri USB device controller, timer, UART, GPIO, SPI flash)",
  }),
  new DocSource({
    name: "luna",
    type: "git",
    format: "rst",
    url: "https://github.com/greatscottgadgets/luna.git",
    paths: ["docs"],
    rootPath: "docs",
    tags: ["hardware"],
    description: "LUNA - Amaranth USB gateware framework (USB device stacks, ULPI/UTMI PHY interfaces, custom hardware)",
  }),
  new DocSource({
    name: "luna-src",
    type: "git",
    format: "txt",
    url: "https://github.com/greatscottgadgets/luna.git",
    paths: ["luna/gateware", "examples", "README.md"],
    txtExtensions: ["md"],
    tags: ["hardware"],
    description: "LUNA gateware source: USB2/USB3 device stacks, endpoints, requests, ULPI/UTMI/PIPE PHY interfaces, streams, analyzer",
  }),
  // paths holds all of docs/: eptri.rst includes ../images/eptri/*.rst.
  new DocSource({
    name: "luna-soc",
    type: "git",
    format: "rst",
    url: "https://github.com/greatscottgadgets/luna-soc.git",
    paths: ["docs"],
    rootPath: "docs/source",
    tags: ["hardware"],
    description: "luna-soc - Amaranth SoC library docs: eptri USB device controller (registers, transfer sequences)",
  }),
  new DocSource({
    name: "luna-soc-src",
    type: "git",
    format: "txt",
    url: "https://github.com/greatscottgadgets/luna-soc.git",
    paths: ["luna_soc", "examples/hello-rust/firmware", "README.md"],
    txtExtensions: ["rs", "md"],
    tags: ["hardware"],
    description: "luna-soc source: VexRiscv/Minerva SoC builder, eptri USB peripheral, UART/timer/SPI flash/ILA cores, SVD and C/Rust header generators",
  }),
  new DocSource({
    name: "facedancer",
    type: "git",
    format: "rst",
    url: "https://github.com/greatscottgadgets/facedancer.git",
    paths: ["docs/source"],
    rootPath: "docs/source",
    tags: ["hardware", "security"],
    description: "Facedancer - emulate USB devices in Python (Cynthion moondancer backend): getting started, library overview, USB proxy, examples",
  }),
  new DocSource({
    name: "facedancer-src",
    type: "git",
    format: "txt",
    url: "https://github.com/greatscottgadgets/facedancer.git",
    paths: ["facedancer", "examples", "README.md"],
    txtExtensions: ["md"],
    tags: ["hardware", "security"],
    description: "Facedancer source: device/configuration/interface/endpoint model, request handlers, USB proxy and filters, moondancer/greatdancer backends, HID keyboard and mass-storage devices",
  }),
  new DocSource({
    name: "packetry",
    type: "git",
    format: "rst",
    url: "https://github.com/greatscottgadgets/packetry.git",
    paths: ["docs/source"],
    rootPath: "docs/source",
    tags: ["hardware", "security"],
    description: "Packetry - USB 2.0 capture and analysis app for Cynthion (capture, decoding, file formats)",
  }),
  new DocSource({
    name: "packetry-src",
    type: "git",
    format: "txt",
    url: "https://github.com/greatscottgadgets/packetry.git",
    paths: ["src"],
    txtExtensions: ["rs"],
    tags: ["hardware", "security"],
    description: "Packetry Rust source: Cynthion and iCE40-usbtrace capture backends (USB vendor protocol), packet/transaction/transfer decoder, capture database, pcap/pcapng import and export, UI",
  }),
  new DocSource({
    name: "apollo-src",
    type: "git",
    format: "txt",
    url: "https://github.com/greatscottgadgets/apollo.git",
    paths: ["apollo_fpga", "firmware/src", "README.md"],
    txtExtensions: ["c", "md"],
    tags: ["hardware"],
    description: "Apollo - Cynthion's SAMD11 debug controller: firmware (JTAG, FPGA configuration, USB switch, vendor requests) and the apollo_fpga host library (ECP5 programming, SPI flash bridge, ILA)",
  }),
  new DocSource({
    name: "saturn-v-src",
    type: "git",
    format: "txt",
    url: "https://github.com/greatscottgadgets/saturn-v.git",
    paths: ["boards/cynthion", "common", "main.c", "usb.c", "boot.h", "README.md"],
    txtExtensions: ["c", "md"],
    tags: ["hardware"],
    description: "Saturn-V - DFU bootloader for Cynthion's SAMD11/SAMD21 (USB DFU, flash partition, board pins)",
  }),
  new DocSource({
    name: "python-usb-protocol-src",
    type: "git",
    format: "txt",
    url: "https://github.com/greatscottgadgets/python-usb-protocol.git",
    paths: ["usb_protocol", "examples", "README.md"],
    txtExtensions: ["md"],
    tags: ["hardware"],
    description: "python-usb-protocol (usb_protocol) source: USB descriptor types, parsers and emitters (standard, CDC, UAC1-3, MIDI, Microsoft OS 1.0) used by LUNA and Facedancer",
  }),
  new DocSource({
    name: "pyfwup-src",
    type: "git",
    format: "txt",
    url: "https://github.com/greatscottgadgets/pyfwup.git",
    paths: ["fwup", "fwup_utils", "README.md"],
    txtExtensions: ["md"],
    tags: ["hardware"],
    description: "pyfwup source: Python DFU, FX3, LPC43xx and micronucleus firmware upgraders (Cynthion firmware updates)",
  }),
  new DocSource({
    name: "cynthion-test-src",
    type: "git",
    format: "txt",
    url: "https://github.com/greatscottgadgets/cynthion-test.git",
    txtExtensions: ["md"],
    tags: ["hardware"],
    description: "Cynthion production test software: test sequence, self-test and speed-test gateware drivers, measurement ranges, error codes",
  }),
  new DocSource({
    name: "cynthion-uac-src",
    type: "git",
    format: "txt",
    url: "https://github.com/greatscottgadgets/cynthion-uac.git",
    paths: ["uac", "slides/slides.md", "README.md"],
    txtExtensions: ["md"],
    tags: ["hardware"],
    description: "USB Audio Class 2 device gateware for Cynthion (UAC2 descriptors, isochronous streaming, clock generation, DAC) plus talk slides",
  }),
  new DocSource({
    name: "amaranth",
    type: "git",
    format: "rst",
    url: "https://github.com/amaranth-lang/amaranth.git",
    paths: ["docs"],
    rootPath: "docs",
    tags: ["hardware"],
    description: "Amaranth HDL language guide, tutorial, standard library (wiring, streams, FIFOs, CDC, data layouts) and platform reference",
  }),
  // Hugo tag feed with root-relative <link>s (rss.ts resolves them).
  new DocSource({
    name: "gsg-cynthion-blog",
    type: "http",
    format: "html",
    url: "https://greatscottgadgets.com/",
    discovery: "rss",
    discoveryUrl: "https://greatscottgadgets.com/tags/cynthion/index.xml",
    tags: ["hardware", "blogs"],
    description: "Great Scott Gadgets blog posts tagged Cynthion (design updates, manufacturing, Packetry, use cases)",
  }),

];
