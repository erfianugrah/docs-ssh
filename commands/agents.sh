#!/bin/sh
# Generates agent instruction snippets in the right format for each tool.
#
# Usage:
#   ssh ... agents                → AGENTS.md (raw SSH patterns for any agent)
#   ssh ... agents pi             → AGENTS.md tuned for Pi (references docs_* extension tools)
#   ssh ... agents opencode       → AGENTS.md tuned for OpenCode (references custom docs_* tools)
#   ssh ... agents claude         → CLAUDE.md format (raw SSH)
#   ssh ... agents cursor         → .cursorrules format (raw SSH)
#   ssh ... agents gemini         → GEMINI.md format (raw SSH)
#   ssh ... agents skill          → SKILL.md with YAML frontmatter
#   ssh ... agents help           → show all formats

HOST="${DOCS_SSH_HOST:-localhost}"
PORT="${DOCS_SSH_PORT:-2222}"
USER="docs"

. "$(dirname "$0")/lib/docs.sh"

# Dynamic parts from what's actually in the container
ALL_SOURCES=$(ls -1 "$DOCS_ROOT"/ | grep -v '^_')
DOC_SOURCES=$(echo "$ALL_SOURCES" | grep -v '\-api$' | tr '\n' ', ' | sed 's/,$//' | sed 's/,/, /g')
API_SOURCES=$(echo "$ALL_SOURCES" | grep '\-api$' | tr '\n' ', ' | sed 's/,$//' | sed 's/,/, /g')
SOURCES=$(echo "$ALL_SOURCES" | tr '\n' ', ' | sed 's/,$//' | sed 's/,/, /g')
SOURCE_COUNT=$(echo "$ALL_SOURCES" | wc -l | tr -d ' ')
FILE_COUNT=$(docs_file_count)
SSH="ssh -p $PORT $USER@$HOST"
GROUPS_FILE="$DOCS_ROOT/_source_groups.json"

# Generate "Related source groups" from _source_groups.json (or fallback to static)
generate_source_groups() {
  if [ -f "$GROUPS_FILE" ] && command -v jq >/dev/null 2>&1; then
    echo "### Related source groups"
    echo ""
    echo "When searching one source, check related sources for cross-referencing:"
    echo ""
    jq -r 'to_entries | sort_by(.key) | .[] | "- **\(.value.label)**: \(.value.sources | join(", "))"' "$GROUPS_FILE"
  else
    # Fallback: minimal static list if jq or JSON unavailable
    echo "### Related source groups"
    echo ""
    echo "Run \`docs_sources\` or \`ssh ... sources\` to see all available sources."
  fi
}

# ─── Dynamic example data ───────────────────────────────────────────
# File paths, line numbers, and grep patterns resolved from the live
# index + actual files.  Search queries use stable concepts ("row
# security", "dns record") — the underlying file paths are what
# changes between doc refreshes.

# Doc workflow: postgres "row security" (universal, always present)
_eg_doc=$(rg -i 'row security' "$DOCS_ROOT/_index.tsv" 2>/dev/null | grep '^postgres/' | head -1 | cut -f1)
: "${_eg_doc:=postgres/ddl-rowsecurity.md}"
EG_DOC="/docs/$_eg_doc"
EG_DOC_H2=$(rg -n '^## ' "$DOCS_ROOT/$_eg_doc" 2>/dev/null | head -1 | cut -d: -f1)
: "${EG_DOC_H2:=1}"
EG_DOC_END=$((EG_DOC_H2 + 34))

# API lookup: cloudflare-api "dns record" (stable, well-known endpoint)
_eg_api=$(rg -i 'dns.record' "$DOCS_ROOT/_index.tsv" 2>/dev/null | grep '^cloudflare-api/' | head -1 | cut -f1)
: "${_eg_api:=cloudflare-api/api/dns-records-for-a-zone.md}"
EG_API="/docs/$_eg_api"
EG_API_GREP=$(rg '^## POST ' "$DOCS_ROOT/$_eg_api" 2>/dev/null | head -1 | sed 's|.*/||; s/ .*//')
: "${EG_API_GREP:=dns_records}"

# Parse subcommand from SSH_ORIGINAL_COMMAND (e.g. "agents claude" → "claude")
FORMAT="${SSH_ORIGINAL_COMMAND#agents}"
FORMAT=$(echo "$FORMAT" | sed 's/^ *//' | tr '[:upper:]' '[:lower:]')
: "${FORMAT:=default}"

# ─── Skill frontmatter ──────────────────────────────────────────────

emit_skill_frontmatter() {
  cat << SKILL_FM
---
name: docs-ssh
description: Search and read documentation for ${SOURCES} over SSH (or MCP for chat LLMs). Use when working with any of these technologies, debugging issues, or implementing features.
---

SKILL_FM
}

# ─── Remote MCP note (shared by all instruction formats) ─────────────────
# Chat LLMs that can't open SSH reach the same tools over MCP.

emit_mcp_note() {
  cat << MCP

### Remote MCP (chat LLMs without SSH)

Chat LLMs that cannot open an SSH connection (Claude.ai custom connectors, ChatGPT connectors) reach the same six tools over the Model Context Protocol (Streamable HTTP transport). Add this endpoint as a remote/custom MCP connector:

    https://$HOST/mcp

It exposes the same six documentation tools (search / read / grep / find / summary / sources) with the same search -> summary -> targeted-read efficiency (not full-page dumps). Stateless, read-only, open (public docs). Agents that already have SSH or the equivalent tools should keep using those.
MCP
}

# ─── Instructions for agents WITH custom tools installed ────────────
# OpenCode has docs_search, docs_read, docs_grep, docs_find, docs_summary,
# docs_links, docs_related, docs_sources as first-class tools.  The agent should NEVER fall back to
# raw SSH — the tools handle connection, output capping, and structured
# parsing automatically.

emit_tools_instructions() {
  cat << EOF
## Documentation

Docs server at \`$HOST\` — ${SOURCE_COUNT} sources (docs + API specs), searchable markdown over SSH. Check docs before implementing/debugging.

**Always use custom \`docs_search\`, \`docs_read\`, \`docs_grep\`, \`docs_find\`, \`docs_summary\`, \`docs_links\`, \`docs_related\`, \`docs_sources\` tools.** No raw \`ssh\` or \`Bash\` for docs access.

### Sources

${DOC_SOURCES}

### API Reference Sources

OpenAPI specs converted to per-endpoint-group markdown. Each has \`api/overview.md\` (endpoint index) + \`api/{tag}.md\` files.

${API_SOURCES}

**API lookup pattern:**
1. \`docs_search(query="dns record", source="cloudflare-api")\` — find endpoint group
2. \`docs_grep(query="POST.*${EG_API_GREP}", path="/docs/cloudflare-api/")\` — find exact endpoint
3. \`docs_read(path="${EG_API}")\` — read full endpoint group

### Workflow: search -> summary -> targeted read

1. **Search** index for relevant files:
   \`docs_search(query="row security", source="postgres")\`

2. **Outline** promising file:
   \`docs_summary(path="${EG_DOC}")\`

3. **Read only needed section** (e.g. lines ${EG_DOC_H2}-${EG_DOC_END}):
   \`docs_read(path="${EG_DOC}", offset=${EG_DOC_H2}, lines=35)\`

### Tools

| Tool | Purpose | When |
|------|---------|------|
| \`docs_search\` | Search titles+summaries | First step — find files fast (index ~15x smaller than raw docs) |
| \`docs_summary\` | Headings/outline of file | Before reading — find right section |
| \`docs_read\` | Read file or line range | After summary — read only what needed |
| \`docs_grep\` | Regex search + context lines | Find content within files |
| \`docs_find\` | Find files by name pattern | Know part of filename |
| \`docs_links\` | Outgoing links + backlinks of a page | To find related pages (direction=out/in, titles from the index) |
| \`docs_related\` | Pages most similar in meaning (embedding neighbours) | After a read - similar pages with no explicit link (maxResults, default 8) |
| \`docs_sources\` | List sources + file counts | Check what available |

### Reading the output

Tool output uses stable markers the agent should recognise:

- \`[url] <public URL>\` - the original public URL for the file, when known. Cite this in your response; fall back to the \`[source]\` path when no \`[url]\` line is present. \`docs_search\` rows may carry it as a 4th tab-separated column.
- \`[file] N lines, M bytes\` — prefix on full \`docs_read\` results. Use this to decide whether to re-read with \`offset\`/\`lines\` next time.
- \`**matched text**\` — \`docs_grep\` wraps matched substrings in bold so match positions are visible without re-scanning.
- \`(showing X of Y)\` — truncation notice in \`docs_search\` / \`docs_grep\`. Narrow the query or raise \`maxResults\`.
- \`[truncated N chars — use docs_read with offset/lines or docs_summary ...]\` — output hit the 51K char cap. Follow the hint.
- \`[error] command timed out ...\` — server killed the command at 60s. Narrow path/regex; don't retry the same query.
- \`[error] SSH connection failed: ...\` — network issue. Retry after a short delay.
- \`[no results for "..."]\` — search found nothing after index + filename + content fallback. Try a different term or \`docs_grep\` across \`/docs/\`.

### Token tips

- \`docs_search\` searches index (~15x smaller than raw docs)
- \`docs_summary\` before \`docs_read\` — find right line range first
- \`offset+lines\`: 35 lines = ~140 tokens vs ~2K for full file
- \`docs_read\` with only \`offset\`: reads from that line to EOF (bat open range)
- \`docs_grep\` with source path: \`docs_grep(query="RLS", path="/docs/postgres/")\` faster than searching all
- \`source\` param: \`docs_search(query="auth", source="supabase")\` filters to one source
- API specs: \`docs_read(path="/docs/{source}-api/api/overview.md")\` for endpoint index
$(emit_mcp_note)
$(generate_source_groups)
EOF
}

# ─── Instructions for agents WITHOUT custom tools (raw SSH) ─────────
# Claude Code, Cursor, Gemini, Copilot, etc. use their Bash tool to
# run SSH commands directly.

emit_ssh_instructions() {
  cat << EOF
## Documentation

A docs server at \`$HOST\` serves ${FILE_COUNT}+ documentation pages across ${SOURCE_COUNT} sources as searchable markdown files over SSH. Always check docs before implementing features, debugging issues, or answering questions about these technologies.

### SSH connection

All commands use: \`$SSH "<command>"\`

To suppress host key warnings (recommended for automation), add these SSH options:
\`-o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null -o LogLevel=ERROR\`

Or add to \`~/.ssh/config\`:

\`\`\`
Host $HOST
  User $USER
  Port $PORT
  StrictHostKeyChecking no
  UserKnownHostsFile /dev/null
  LogLevel ERROR
\`\`\`

### Sources

${DOC_SOURCES}

All docs live under \`/docs/{source}/\` as markdown files.

### API Reference Sources

OpenAPI specs converted to per-endpoint-group markdown. Each has \`api/overview.md\` (endpoint index) + \`api/{tag}.md\` files.

${API_SOURCES}

**API lookup pattern:**
\`\`\`bash
# Find endpoint group
$SSH "rg -i 'dns record' /docs/cloudflare-api/api/overview.md"
# Find exact endpoint
$SSH "rg 'POST.*${EG_API_GREP}' /docs/cloudflare-api/"
# Read full endpoint group
$SSH "bat --plain --paging=never --color=never ${EG_API}"
\`\`\`

### Recommended workflow

Use a **search → summary → targeted read** pattern to minimise token usage:

1. **Search** the index to find relevant files:
   \`\`\`bash
   $SSH "rg -i 'row security' /docs/_index.tsv"
   \`\`\`

2. **Get the outline** of a promising file:
   \`\`\`bash
   $SSH "rg -n '^#' ${EG_DOC}"
   \`\`\`

3. **Read only the section you need** (e.g. lines ${EG_DOC_H2}-${EG_DOC_END}):
   \`\`\`bash
   $SSH "bat --plain --paging=never --color=never --line-range=${EG_DOC_H2}:${EG_DOC_END} ${EG_DOC}"
   \`\`\`

### Available tools

| Tool | Purpose | Example |
|------|---------|---------|
| \`rg\` (ripgrep) | Fast regex search across files | \`rg -i 'pattern' /docs/supabase/\` |
| \`rg --json\` | Structured search with exact line numbers | \`rg --json 'auth' /docs/supabase/\` |
| \`grep\` | Basic text search | \`grep -rl 'query' /docs/\` |
| \`bat\` | Read files with line numbers | \`bat --plain --paging=never /docs/file.md\` |
| \`bat --line-range\` | Read specific line ranges | \`bat --plain --paging=never --line-range=10:50 /docs/file.md\` |
| \`cat\` | Read entire files (no line numbers) | \`cat /docs/file.md\` |
| \`head\`/\`tail\` | Read start/end of files | \`head -30 /docs/file.md\` |
| \`find\` | Find files by name pattern | \`find /docs/aws -name '*lambda*'\` |
| \`tree\` | Browse directory structure | \`tree /docs/cloudflare/ -L 2\` |
| \`wc\` | Count lines/words/files | \`find /docs/vercel -name '*.md' \| wc -l\` |
| \`less\` | Page through large files (interactive) | \`less /docs/file.md\` |

### Common patterns

\`\`\`bash
# Search across ALL docs for a topic
$SSH "rg -il 'edge functions' /docs/"

# Search within a specific source
$SSH "rg -i 'deploy' /docs/cloudflare/"

# Search with context lines around matches
$SSH "rg -i -C3 'CREATE POLICY' /docs/postgres/"

# Get structured JSON results with exact line numbers
$SSH "rg --json 'partial index' /docs/postgres/"

# Browse what's available in a source
$SSH "tree /docs/nextjs/ -L 2"

# Read a file with line numbers for precise references
$SSH "bat --plain --paging=never --color=never ${EG_DOC}"

# Read only lines 10-40 of a file
$SSH "bat --plain --paging=never --color=never --line-range=10:40 ${EG_DOC}"

# Search the pre-built index (fastest — searches titles and summaries)
$SSH "rg -i 'authentication' /docs/_index.tsv | head -10"

# Search index filtered to one source
$SSH "rg -i 'auth' /docs/_index.tsv | rg '^supabase/'"

# Get all headings in a file (document outline)
$SSH "rg -n '^#' ${EG_DOC}"

# Public URL of a file, to cite instead of the /docs path (tab-separated
# <source>/<path> -> URL; fixed-string match on the path relative to /docs)
$SSH "rg -F -m1 '${EG_DOC#/docs/}	' /docs/_origins.tsv | cut -f2"

# Pipe and combine commands
$SSH "rg -il 'cron' /docs/ | head -5 | while read f; do echo \"--- \\\$f ---\"; head -3 \"\\\$f\"; done"
\`\`\`

### Performance tips

- **Cite public URLs**: \`/docs/_origins.tsv\` maps each file (\`<source>/<path>\`) to its original public URL. Cite that URL; fall back to the \`/docs/...\` path when a file has no entry.
- **Search the index first**: \`rg -i 'query' /docs/_index.tsv\` searches titles+summaries (index is ~15x smaller than raw docs).
- **Use \`rg\` over \`grep\`**: ripgrep is 10-50x faster for large directory searches.
- **Limit output**: Pipe through \`head -N\` when searching broadly to avoid overwhelming context.
- **Use \`--line-range\`**: Read specific sections instead of entire files (30 lines ~120 tokens vs 500 lines ~2K tokens).
- **Use \`-l\` for file lists**: \`rg -il 'pattern'\` returns only filenames, not content.
- **Get structure first**: \`rg -n '^#' /docs/file.md\` shows headings with line numbers before reading full file.
$(emit_mcp_note)
$(generate_source_groups)
EOF
}

# ─── Format routing ──────────────────────────────────────────────────

case "$FORMAT" in
  pi)
    # Pi coding agent — same docs_* tool names as OpenCode, TypeBox extension API
    emit_tools_instructions
    ;;
  opencode)
    # OpenCode has custom tools — tell agent to use them, not raw SSH
    emit_tools_instructions
    ;;
  skill)
    emit_skill_frontmatter
    emit_ssh_instructions
    ;;
  claude)
    echo "# CLAUDE.md"
    echo ""
    emit_ssh_instructions
    ;;
  cursor)
    emit_ssh_instructions
    ;;
  gemini)
    echo "# GEMINI.md"
    echo ""
    emit_ssh_instructions
    ;;
  help|--help|-h)
    cat << USAGE
Usage: $SSH agents [format]

Formats:
  (default)    AGENTS.md — raw SSH patterns for any agent
  pi           AGENTS.md tuned for Pi (references docs_* extension tools)
  opencode     AGENTS.md tuned for OpenCode (references custom docs_* tools)
  claude       CLAUDE.md with header
  cursor       .cursorrules format
  gemini       GEMINI.md with header
  skill        SKILL.md with YAML frontmatter (on-demand skill for any tool)

Chat LLMs without SSH: add https://$HOST/mcp as a remote MCP connector.

Examples:
  $SSH agents pi >> ~/.pi/agent/AGENTS.md
  $SSH agents >> AGENTS.md
  $SSH agents opencode > ~/.config/opencode/AGENTS.md
  $SSH agents claude >> CLAUDE.md
  $SSH agents cursor >> .cursorrules
  $SSH agents gemini >> GEMINI.md
  $SSH agents skill > .opencode/skills/docs-ssh/SKILL.md
USAGE
    ;;
  default|*)
    # Default: raw SSH patterns (works with any agent)
    emit_ssh_instructions
    ;;
esac
