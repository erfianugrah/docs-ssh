# ─── Stage 1: fetch and normalise docs ───────────────────────────────────────
FROM node:26-alpine AS fetcher

# python3 + jinja2 back the TRaSH-Guides converter's full-Jinja renderer
# (see src/ingestors/jinja-render.py) - no JS template engine handles the
# Python object semantics those templates use.
RUN apk add --no-cache git curl rsync python3 py3-jinja2 py3-docutils poppler-utils

WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# pnpm from npm like CI (ci.yml): Node 25+ no longer ships corepack
RUN npm install -g pnpm@10 && pnpm install --frozen-lockfile

COPY tsconfig.json ./
COPY src/ ./src/

ARG DOCS_PREBUILT=false
ENV DOCS_OUT_DIR=/docs
ENV DOCS_WORK_DIR=/tmp/docs-work
ENV DOCS_MAX_AGE=0

COPY docs* /docs-ctx/
RUN if [ "$DOCS_PREBUILT" = "true" ] && [ -d "/docs-ctx" ] && [ "$(ls -A /docs-ctx 2>/dev/null)" ]; then \
  mkdir -p /docs && cp -r /docs-ctx/* /docs/; \
  elif [ "$DOCS_PREBUILT" != "true" ]; then \
  node --import tsx/esm src/index.ts; \
  else \
  echo "ERROR: DOCS_PREBUILT=true but no docs/ directory in build context" && exit 1; \
  fi && \
  rm -rf /docs-ctx

# Build the search index while we still have Node + the source on disk.
# Output is part of the docs artefact copied to stage 2.
RUN find /docs -name '.stamp.json' -delete \
 && node --import tsx/esm src/commands/build-index.ts /docs /docs/_index.tsv

# Split /docs into 32 stable buckets + a top-level-files layer, with all
# times zeroed, so an unchanged bucket is byte-identical to the last build
# and its layer is neither pushed nor pulled again. The
# runtime stage copies each bucket as its own layer.
RUN node --import tsx/esm src/commands/layer-buckets.ts /docs /layers

# ─── Stage 1b: compile the MCP-over-HTTP server to a single binary ────────────
# Bun --compile bundles the runtime + deps into one executable, so the Alpine
# runtime stage needs no Node/node_modules (only libstdc++/libgcc, added below).
FROM oven/bun:1-alpine AS mcp-builder
WORKDIR /app
COPY mcp-builder.package.json ./package.json
RUN bun install --no-save
COPY tsconfig.json ./
COPY src/mcp/ ./src/mcp/
# docs-service imports the source-name matcher.
COPY src/shared/source-suggest.ts ./src/shared/
# No --target: compiles for the build platform's arch (musl on alpine),
# which matches the runtime stage under a consistent buildx --platform.
RUN bun build --compile src/mcp/main.ts --outfile /docs-mcp

# ─── Stage 2: SSH server ──────────────────────────────────────────────────────
FROM alpine:3.25

# Link GHCR package to the repository so GITHUB_TOKEN gets write access
LABEL org.opencontainers.image.source=https://github.com/erfianugrah/docs-ssh

# libstdc++/libgcc are required by the Bun-compiled MCP binary on musl.
RUN apk add --no-cache openssh bash ripgrep jq busybox-extras bat tree less \
  libstdc++ libgcc

# Create restricted docs user — empty password for passwordless SSH access
RUN addgroup -S docs && adduser -S -G docs -s /bin/bash docs \
  && passwd -d docs

# Copy docs (now including the pre-built /docs/_index.tsv produced in
# stage 1 by build-index.ts) - owned by root, readable by all. One layer per
# bucket from src/commands/layer-buckets.ts: a rebuild ships
# only the buckets whose sources changed. `top` (_index.tsv and the other
# top-level files, which change with any doc) goes last. The list must match
# BUCKETS; tests/unit/commands/layer-buckets.test.ts enforces it.
COPY --from=fetcher /layers/00/ /
COPY --from=fetcher /layers/01/ /
COPY --from=fetcher /layers/02/ /
COPY --from=fetcher /layers/03/ /
COPY --from=fetcher /layers/04/ /
COPY --from=fetcher /layers/05/ /
COPY --from=fetcher /layers/06/ /
COPY --from=fetcher /layers/07/ /
COPY --from=fetcher /layers/08/ /
COPY --from=fetcher /layers/09/ /
COPY --from=fetcher /layers/10/ /
COPY --from=fetcher /layers/11/ /
COPY --from=fetcher /layers/12/ /
COPY --from=fetcher /layers/13/ /
COPY --from=fetcher /layers/14/ /
COPY --from=fetcher /layers/15/ /
COPY --from=fetcher /layers/16/ /
COPY --from=fetcher /layers/17/ /
COPY --from=fetcher /layers/18/ /
COPY --from=fetcher /layers/19/ /
COPY --from=fetcher /layers/20/ /
COPY --from=fetcher /layers/21/ /
COPY --from=fetcher /layers/22/ /
COPY --from=fetcher /layers/23/ /
COPY --from=fetcher /layers/24/ /
COPY --from=fetcher /layers/25/ /
COPY --from=fetcher /layers/26/ /
COPY --from=fetcher /layers/27/ /
COPY --from=fetcher /layers/28/ /
COPY --from=fetcher /layers/29/ /
COPY --from=fetcher /layers/30/ /
COPY --from=fetcher /layers/31/ /
COPY --from=fetcher /layers/top/ /

# Build the per-source sources.json and the post-build health report.
# These two are tiny POSIX-sh scripts and don't justify Node in the
# runtime stage; the heavier _index.tsv build runs in stage 1 instead.
COPY build-sources-json.sh build-health-check.sh /tmp/
RUN sh /tmp/build-sources-json.sh /docs > /docs/_sources.json \
 && sh /tmp/build-health-check.sh /docs /docs/_index.tsv \
 && rm /tmp/build-sources-json.sh /tmp/build-health-check.sh

# sshd configuration + command logger + built-in commands + entrypoint
RUN mkdir -p /var/run/sshd /var/log /var/lib/docs-ssh/log /usr/local/lib/docs-ssh/lib
COPY sshd_config /etc/ssh/sshd_config
COPY log-cmd.sh /usr/local/bin/log-cmd
COPY entrypoint.sh /usr/local/bin/entrypoint
COPY --from=mcp-builder /docs-mcp /usr/local/bin/docs-mcp
RUN chmod +x /usr/local/bin/docs-mcp
COPY commands/ /usr/local/lib/docs-ssh/
RUN chmod +x /usr/local/bin/log-cmd /usr/local/bin/entrypoint \
  /usr/local/lib/docs-ssh/*.sh /usr/local/lib/docs-ssh/lib/*.sh

# Landing page — served by busybox httpd on port 8080
# Placeholders injected at build time; JS fallback for self-hosted builds.
# Sources grid populated from build-time _sources.json.
# _source_health.json (only in gated builds) is served beside it for the
# daily source-age check.
ARG VERSION=
ARG SSH_HOST=localhost
ARG SSH_PORT=2222
COPY public/ /usr/local/lib/docs-ssh/
RUN cp /docs/_sources.json /usr/local/lib/docs-ssh/_sources.json \
 && SOURCE_COUNT=$(jq '((.docs // []) | length) + ((.api // []) | length)' /docs/_sources.json) \
 && PAGE=/usr/local/lib/docs-ssh/index.html \
 && sed -i "s/__SOURCE_COUNT__/${SOURCE_COUNT}/g" "$PAGE" \
 && if [ -n "$VERSION" ]; then sed -i "s/__VERSION__/$VERSION/g" "$PAGE"; fi \
 && if [ "$SSH_HOST" != "localhost" ]; then sed -i "s/__HOST__/$SSH_HOST/g" "$PAGE"; fi \
 && if [ "$SSH_PORT" != "2222" ]; then sed -i "s/__PORT__/$SSH_PORT/g" "$PAGE"; fi \
 && sed -i "s/__HOST__/localhost/g; s/__PORT__/2222/g" "$PAGE" \
 && if [ -f /docs/_source_health.json ]; then cp /docs/_source_health.json /usr/local/lib/docs-ssh/; fi

# VERSION (declared as ARG above for the landing page) is surfaced to the
# MCP server's serverInfo.version at runtime.
ENV VERSION=$VERSION
ENV MCP_STATIC_DIR=/usr/local/lib/docs-ssh

EXPOSE 2222 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD ssh -o StrictHostKeyChecking=no -o BatchMode=yes -p 2222 docs@localhost "echo ok" || exit 1

ENTRYPOINT ["/usr/local/bin/entrypoint"]
