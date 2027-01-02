#!/bin/sh
# Dynamic — always reflects what's actually in the container.
# Sources lib/colors.sh for TTY-aware coloring.

LIB_DIR="$(dirname "$0")/lib"
. "$LIB_DIR/colors.sh"
. "$LIB_DIR/docs.sh"

printf '%s%sAvailable documentation sources:%s\n\n' "${C_BOLD}" "${C_PURPLE}" "${C_RESET}"

print_source() {
  printf "  %s%-20s%s %s%6s files%s  %s%s%s\n" \
    "${C_GREEN}" "$1" "${C_RESET}" \
    "${C_BOLD}" "$2" "${C_RESET}" \
    "${C_DIM}" "$3" "${C_RESET}"
}

# Counts and sizes from the build-time _sources.json; walk the tree when it
# is missing or incomplete (local containers, older files without sizes).
if rows=$(source_rows) && printf '%s\n' "$rows" | awk -F'\t' '$3 == "" {exit 1}'; then
  printf '%s\n' "$rows" | while IFS='	' read -r name count size; do
    print_source "$name" "$count" "$size"
  done
  # The total also counts the files beside the source directories.
  total=$(($(docs_file_count) + $(find "$DOCS_ROOT" -maxdepth 1 -type f | wc -l)))
else
  for d in "$DOCS_ROOT"/*/; do
    print_source "$(basename "$d")" "$(find "$d" -type f | wc -l)" "$(du -sh "$d" | cut -f1)"
  done
  total=$(find "$DOCS_ROOT" -type f | wc -l)
fi

echo ""
printf '%sTotal:%s %s%s files%s\n' \
  "${C_BOLD}" "${C_RESET}" "${C_PURPLE}" "$total" "${C_RESET}"
