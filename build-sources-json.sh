#!/bin/sh
# Generates /docs/_sources.json at Docker build time from actual /docs/ contents.
# Used by the landing page to render source grid and count dynamically.
#
# Usage: sh build-sources-json.sh /docs > /docs/_sources.json

DOCS_ROOT="${1:-/docs}"

# Written by the docs gate; adds each source's last fetch and fault.
HEALTH="$DOCS_ROOT/_source_health.json"

# One du pass; the sources builtin prints these instead of walking the tree.
SIZES=$(du -sh "$DOCS_ROOT"/*/)

entry() {
  size=$(printf '%s\n' "$SIZES" | awk -F'\t' -v n="$1" \
    '{p = $2; sub(/\/+$/, "", p); sub(/.*\//, "", p)} p == n {print $1}')
  if [ -f "$HEALTH" ]; then
    jq -nc --arg name "$1" --argjson count "$2" --arg size "$size" --slurpfile h "$HEALTH" \
      '{name:$name,count:$count,size:$size}
       + ($h[0].sources[$name] // {} | {fetchedAt, problem} | with_entries(select(.value != null)))'
  else
    jq -nc --arg name "$1" --argjson count "$2" --arg size "$size" '{name:$name,count:$count,size:$size}'
  fi
}

printf '{"docs":['
first=1
for d in "$DOCS_ROOT"/*/; do
  name=$(basename "$d")
  case "$name" in _*) continue ;; esac
  case "$name" in *-api) continue ;; esac
  count=$(find "$d" -type f | wc -l)
  [ "$first" -eq 0 ] && printf ','
  entry "$name" "$count"
  first=0
done
printf '],"api":['
first=1
for d in "$DOCS_ROOT"/*-api/; do
  [ ! -d "$d" ] && continue
  name=$(basename "$d")
  count=$(find "$d" -type f | wc -l)
  [ "$first" -eq 0 ] && printf ','
  entry "$name" "$count"
  first=0
done
printf ']}'
