# docs-ssh

Self-hosted SSH docs server for AI agents. Serves 497 documentation sources — including Supabase, Cloudflare, Vercel, AWS, Docker, Kubernetes, Next.js, React, PostgreSQL, Terraform, MDN, Pi, and more — plus blogs, changelogs, and OpenAPI specs as a searchable markdown filesystem over SSH. See `src/application/sources.ts` for the full list.

## Get started

```bash
docker run -d -p 2222:2222 ghcr.io/YOUR_USER/docs-ssh:latest
```

Then set up your agent. Pick the path for your tool:

### Pi

`tools pi` generates a Pi extension (TypeBox / `@earendil-works/pi-coding-agent`). No extra dependencies — Pi ships the required packages.

```bash
# Global install (all projects)
ssh -p 2222 docs@localhost tools pi > ~/.pi/agent/extensions/docs.ts

# Add agent instructions to Pi's global AGENTS.md
ssh -p 2222 docs@localhost agents pi >> ~/.pi/agent/AGENTS.md

# Optional: on-demand skill
mkdir -p ~/.pi/agent/skills/docs-ssh
ssh -p 2222 docs@localhost agents skill > ~/.pi/agent/skills/docs-ssh/SKILL.md
```

### OpenCode

`tools` generates an OpenCode custom tools file (Zod). Requires `zod` in your project.

```bash
mkdir -p .opencode/tools
ssh -p 2222 docs@localhost tools > .opencode/tools/docs.ts
npm install --save-dev zod

# Add agent instructions
ssh -p 2222 docs@localhost agents opencode >> AGENTS.md

# Optional: on-demand skill
mkdir -p .opencode/skills/docs-ssh
ssh -p 2222 docs@localhost agents skill > .opencode/skills/docs-ssh/SKILL.md
```

### Claude Code / Cursor / Gemini

No custom tools needed — the agent uses its Bash tool to run SSH commands directly.

```bash
ssh -p 2222 docs@localhost agents claude  >> CLAUDE.md
ssh -p 2222 docs@localhost agents cursor  >> .cursorrules
ssh -p 2222 docs@localhost agents gemini  >> GEMINI.md
```

### Remote MCP (Claude / ChatGPT connectors)

Chat LLMs that can't open an SSH connection - Claude.ai custom connectors, ChatGPT connectors - reach the same docs tools over the [Model Context Protocol](https://modelcontextprotocol.io) (Streamable HTTP transport). Add the endpoint as a remote/custom MCP connector:

```
https://docs.erfi.io/mcp
```

It exposes the same eight tools (`docs_search`, `docs_read`, `docs_grep`, `docs_find`, `docs_summary`, `docs_sources`, `docs_links`, `docs_related`) as the SSH path, running against the in-container docs tree - so it keeps the same search -> summary -> targeted-read token efficiency, **not** the full-page dumps typical of documentation MCP servers. Stateless (no session state, sits behind a CDN cleanly), read-only, and open (public documentation). Origin/Host allowlists guard against DNS-rebinding.

Every `docs_read` / `docs_summary` result starts with a `[source] /docs/<source>/<path>.md` line and, when the mirror knows it, a `[url] https://...` line with the file's original public URL (the fetched page for web sources, the forge file view or the published site for git sources). `docs_search` rows carry the same URL as a 4th tab-separated column. Cite the `[url]`; the `[source]` path is the fallback.

### Not sure? Let the agent decide

```bash
ssh -p 2222 docs@localhost setup | opencode   # or | pi / | claude
```

The `setup` command outputs a structured guide that your agent will read and execute the right steps for your tool.

---

Search and read docs directly:

```bash
ssh -p 2222 docs@localhost "rg -i 'RLS' /docs/supabase/"
ssh -p 2222 docs@localhost "bat --plain --paging=never /docs/supabase/guides/auth.md"
ssh -p 2222 docs@localhost "tree /docs/cloudflare/ -L 2"
ssh -p 2222 docs@localhost "rg --json 'auth' /docs/supabase/"
```

## Built-in commands

| Command | What it does |
|---------|-------------|
| `help` | Show usage and available commands |
| `sources` | List all doc sets with file counts |
| `agents` | Agent instructions — raw SSH patterns (any agent) |
| `agents pi` | Pi format — references `docs_*` extension tools |
| `agents opencode` | OpenCode format — references `docs_*` custom tools |
| `agents claude` | CLAUDE.md format with header |
| `agents cursor` | .cursorrules format |
| `agents gemini` | GEMINI.md format with header |
| `agents skill` | SKILL.md with YAML frontmatter (on-demand skill) |
| `agents help` | Show all available output formats |
| `tools` | OpenCode custom tools file (TypeScript / Zod) |
| `tools pi` | Pi extension file (TypeScript / TypeBox) |
| `tools help` | Show tools format options |
| `setup` | Interactive setup guide (pipe to your agent) |

## What `tools` and `tools pi` generate

Both commands output a **TypeScript file you save locally** — no code is executed during the install. The file implements the docs tools (docs_search, docs_read, docs_grep, docs_find, docs_summary, docs_sources, docs_links, docs_related) as thin wrappers around SSH commands to the docs server.

- `tools` → OpenCode custom tools format (Zod schemas, `.opencode/tools/docs.ts`)
- `tools pi` → Pi extension format (TypeBox, `~/.pi/agent/extensions/docs.ts`)

The generated file contains only the SSH connection constants (host, port) and the tool logic. You can inspect it before saving:

```bash
ssh -p 2222 docs@localhost tools pi | head -30     # preview the pi extension
ssh -p 2222 docs@localhost tools    | head -30     # preview the opencode tools
```

## Token efficiency

The tools use a search → summary → targeted read workflow that's **80% more token-efficient** than MCP tools for the same queries:

| Approach | Tokens | vs MCP |
|----------|--------|--------|
| `docs_search` (file paths) | ~480 | 98% smaller |
| `docs_summary` (headings) | ~200 | n/a |
| `docs_grep` (targeted) | ~1,500 | 77% smaller |
| MCP search (full pages) | ~30,000 | baseline |

Output is capped at 51K chars (~12K tokens) with truncation hints that direct the agent to narrow its query or use offset/limit.

The [remote MCP endpoint](#remote-mcp-claude--chatgpt-connectors) exposes these same tools over HTTP, so chat LLMs get the same efficiency - it returns file paths / headings / targeted ranges, not the ~30K-token full-page dumps that are the table's baseline.

## Doc sources

497 sources covering programming languages, frameworks, databases, cloud platforms, and developer tooling. Full canonical list lives in [`src/application/sources.ts`](src/application/sources.ts); the live server reports counts via:

```bash
ssh -p 2222 docs@docs.erfi.io sources
```

Sources are fetched using the most reliable mechanism the upstream offers, in this preference order (most → least durable):

| Mechanism | Count | Notes |
|-----------|-------|-------|
| **git sparse-checkout** | 273 | Clone the upstream's docs directory. Markdown direct from source (also OpenAPI dirs, SVD register maps, code). |
| **bulk archive** | 1 | archwiki: Arch's `arch-wiki-docs` package (`.pkg.tar.zst`). |
| **rsync module** | 1 | Full IETF RFC corpus (~10k RFCs + BCP/FYI/IEN/STD subseries) via `rsync.rfc-editor.org::rfcs-text-only`. |
| **`llms-full.txt`** | 19 | AI-targeted single-file dump (Cloudflare, Vercel, Next.js, Bitwarden, etc.). |
| **OpenAPI spec** | 25 | Converted to per-endpoint-group markdown at ingestion time. |
| **PDF / texinfo / status feed** | 12 | Vendor datasheets and manuals (`pdftotext`), GNU info manuals, incident history. |
| **per-page HTML scrape** | 166 | Last resort - llms.txt index, toc, sitemap, rss, mediawiki, dokuwiki, URL lists. |

Counts as of 2026-12-04 (497 sources); `src/application/sources.ts` is canonical.

### API reference sources

OpenAPI specs are converted to per-tag markdown at ingestion time. Each output dir has `api/overview.md` (endpoint index) plus one file per tag/group.

Sources named `*-api` (26 as of 2026-12-01) include `aws-api`, `cloudflare-api`, `docker-api`, `kubernetes-api`, `supabase-api`, `stripe-api`, the *arr APIs and `win32-api`; `docs_sources filter=api` lists them all.

## Build from source

```bash
git clone https://github.com/YOUR_USER/docs-ssh
cd docs-ssh
pnpm install
pnpm fetch-docs            # fetches all docs into ./docs/ (parallel, cached)
docker compose up           # serves on port 2222 (uses docker-compose.yml)

# Or build a self-contained image:
pnpm docker:build           # force-refresh docs + docker build
pnpm docker:build:cached    # use cached docs (fastest for iterating)
```

## Production deployment

**Docker Compose** — use `compose.prod.yaml`:

```bash
docker compose -f compose.prod.yaml up -d
```

**Fly.io** — see [`DEPLOY-FLY.md`](DEPLOY-FLY.md) for a complete guide. Quick start:

```bash
fly launch --no-deploy
fly ips allocate-v4          # required for raw TCP (SSH)
fly deploy
```

## Security

- **Post-quantum key exchange** — sntrup761x25519 KEX, chacha20-poly1305/AES-256-GCM ciphers, ETM-only MACs
- **Read-only filesystem** — docs cannot be modified at runtime
- **Capability-restricted** — `cap_drop: ALL`, adds back only CHOWN/SETUID/SETGID/SYS_CHROOT/AUDIT_WRITE
- **no-new-privileges** — processes cannot escalate
- **Runtime host keys** - ed25519 + RSA generated on first start, never baked into the image (the production compose file mounts them from a volume so the key survives redeploys; `compose.prod.yaml` in this repo uses a tmpfs, so its keys change per start)
- **Content sanitised** — ANSI escapes, null bytes, control characters stripped at ingest
- **Path traversal prevented** — `..` stripped from all paths during ingest
- **Output capped** — 51K char limit with truncation hints prevents context window exhaustion
- **Structured query log** - every command and MCP tool call logged as JSON (operation, query, path, cache status) to Docker logs and a file kept 30 days
- **Passwordless by design** — serves public documentation, same model as supabase.sh

## CI workflows

| Workflow | Trigger | What it does |
|----------|---------|-------------|
| `ci.yml` | push / PR / workflow_dispatch | typecheck + unit tests with coverage (test job) + embedder tests (embed) + Docker E2E (e2e) - three parallel jobs |
| `build.yml` | tags `v*`, daily 02:00 UTC, manual | plan from the cached docs' age + fetcher-code diff; fetch only if needed (warm cache on the runner host); build & push `latest` + date (+ semver on tags); deploy to Composer; smoke. A daily run right after a release that fetched is skipped. |
| `check-sources.yml` | push/PR touching fetcher code, daily 00:30 UTC, manual | per-source health probe (~5 min) - catches dead URLs / private repos before the nightly build ships without that source |
| `embed-backfill.yml` | manual | backfill `_related.tsv` embedding neighbours for the whole corpus (dispatch until `pending=0`) |
| `probe-sources.yml` | weekly (Sun 04:00 UTC), manual | probe sources for better ingestion methods (upstream format shifts)

## Development

```bash
pnpm test            # unit tests (vitest)
pnpm test:e2e        # Docker-based E2E tests (requires Docker)
pnpm test:smoke      # smoke tests against live server (DOCS_SSH_HOST=docs.erfi.io)
pnpm test:bench      # token efficiency benchmark (requires live server)
pnpm test:coverage   # with coverage report
pnpm lint            # typecheck only
pnpm generate:tools  # regenerate commands/tools.sh + commands/tools-pi.sh

# Release (bumps package.json, commits, tags, pushes — a `v*` tag triggers build.yml)
pnpm release:patch   # 0.8.3 → 0.8.4
pnpm release:minor   # 0.8.4 → 0.9.0
pnpm release:major   # 0.9.0 → 1.0.0
```
