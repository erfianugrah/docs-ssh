#!/bin/sh
# Source listing without a tree walk.
# Source this file - it exports source_rows() and docs_file_count().
#
# /docs/_sources.json is written at image build by build-sources-json.sh.
# Walking the tree instead (busybox find and du stat every file) takes
# seconds, and longer on a cold cache.

DOCS_ROOT="${DOCS_ROOT:-/docs}"

# "name<TAB>count<TAB>size" per source directory, in the shell's glob order.
# size is empty when the file has none. Fails when the file is missing or
# does not list every directory: callers then walk the tree.
source_rows() {
  [ -s "$DOCS_ROOT/_sources.json" ] || return 1
  printf '%s\n' "$DOCS_ROOT"/*/ | jq -Rrn --slurpfile s "$DOCS_ROOT/_sources.json" '
    ($s[0] | .docs + .api | INDEX(.name)) as $by
    | inputs | rtrimstr("/") | split("/") | last
    | $by[.] // error("unlisted")
    | [.name, .count, .size] | @tsv' 2>/dev/null
}

# Number of files inside the source directories.
docs_file_count() {
  if _rows=$(source_rows); then
    printf '%s\n' "$_rows" | awk -F'\t' '{n += $2} END {print n + 0}'
  else
    find "$DOCS_ROOT" -mindepth 2 -type f | wc -l | tr -d ' '
  fi
}
