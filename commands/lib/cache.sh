#!/bin/sh
# Command result caching.
# Source this file — it exports should_cache, try_cache, exec_and_cache.
#
# Requires: CACHE_DIR (set by log-cmd.sh before sourcing).
#
# Docs are static for the container's lifetime, so identical read/search
# commands always produce the same result.  Stdout, stderr, and exit code
# are stored as separate files keyed by md5 of the command string.
#
# POSIX sh compatible — no bash process substitution (>(tee ...)).
#
# Limits:
#   - Commands with side effects (echo, touch, rm, ...) are never cached
#   - Results > 1 MB are not stored (prevents filling tmpfs)
#   - Cache lives in tmpfs - cleared on container restart
#   - Over CACHE_MAX_KB (default 8 MB, half the prod 16M tmpfs) the whole
#     cache is wiped before the next write
#   - A capture that could not be written, or that ran with the filesystem
#     full, is discarded and the command re-runs uncached.  2026-11-05: the
#     tmpfs filled (no eviction), captures came out 0 bytes, and the empty
#     result was cached as the answer for every new query.

MAX_CACHE_BYTES=1048576  # 1 MB
CACHE_MAX_KB="${CACHE_MAX_KB:-8192}"

# Free KB on the cache filesystem (overridable in tests).
_cache_free_kb() {
  df -kP "$CACHE_DIR" 2>/dev/null | awk 'NR==2 {print $4}'
}

# simplify: wipe-all eviction, not LRU; queries are cheap to recompute.
# LRU if cached-query hit rates drop after evictions (the query log's cached field).
_cache_evict() {
  _used=$(du -sk "$CACHE_DIR" 2>/dev/null | cut -f1)
  if [ "${_used:-0}" -gt "$CACHE_MAX_KB" ]; then
    rm -f "$CACHE_DIR"/* 2>/dev/null
  fi
}

_run_uncached() {
  timeout "${CMD_TIMEOUT:-60}" /bin/bash -c "$1"
}

# Returns 0 (true) if the command is safe to cache.
should_cache() {
  case "$1" in
    echo*|touch*|rm*|mv*|cp*|mkdir*|chmod*|tee*|bash*|sh*) return 1 ;;
    *) return 0 ;;
  esac
}

# Compute cache key from command string.
_cache_key() {
  printf '%s' "$1" | md5sum | cut -d' ' -f1
}

# Try to serve a cached result.  Returns 0 on hit, 1 on miss.
# On hit, writes stdout/stderr and sets CACHE_EXIT_CODE.
try_cache() {
  _key=$(_cache_key "$1")
  _base="$CACHE_DIR/$_key"
  [ -f "${_base}.out" ] || return 1
  cat "${_base}.out"
  [ -f "${_base}.err" ] && [ -s "${_base}.err" ] && cat "${_base}.err" >&2
  CACHE_EXIT_CODE=0
  [ -f "${_base}.rc" ] && CACHE_EXIT_CODE=$(cat "${_base}.rc")
  return 0
}

# Execute a command and cache the result.
# Captures stdout and stderr to temp files, then streams them to the
# client while also persisting for future cache hits.
# Uses only POSIX sh constructs (no bash process substitution).
# Honours CMD_TIMEOUT (set by log-cmd.sh) so cached-path commands
# get the same execution ceiling as uncached ones.
exec_and_cache() {
  _key=$(_cache_key "$1")
  _base="$CACHE_DIR/$_key"
  _timeout="${CMD_TIMEOUT:-60}"

  _cache_evict
  mkdir -p "$CACHE_DIR" 2>/dev/null
  # Subshell: a failed redirect on the special builtin `:` would otherwise
  # exit the whole (non-interactive POSIX) shell.
  if ! ( : >"${_base}.out.tmp" && : >"${_base}.err.tmp" ) 2>/dev/null; then
    rm -f "${_base}.out.tmp" "${_base}.err.tmp" 2>/dev/null
    _run_uncached "$1"
    return $?
  fi

  # Run command, capture stdout and stderr to temp files.
  # We can't tee and stream simultaneously in POSIX sh without process
  # substitution, so we capture first then replay.  For docs queries
  # this adds negligible latency (output is typically <100KB).
  timeout "$_timeout" /bin/bash -c "$1" >"${_base}.out.tmp" 2>"${_base}.err.tmp"
  _exit=$?

  # Filesystem full after the run: the capture may be truncated.
  if [ "$(_cache_free_kb)" = "0" ]; then
    rm -f "${_base}.out.tmp" "${_base}.err.tmp" 2>/dev/null
    _run_uncached "$1"
    return $?
  fi

  # Stream captured output to the client
  cat "${_base}.out.tmp"
  [ -s "${_base}.err.tmp" ] && cat "${_base}.err.tmp" >&2

  # Store exit code
  printf '%d' "$_exit" > "${_base}.rc.tmp"

  # Only persist if stdout is under the size limit AND the command
  # didn't hit the timeout. Caching a timed-out result would replay
  # partial output on the next identical query.
  # timeout(1) exits 124 on kill, OR 143 (128+SIGTERM) when the child
  # inherits the signal status — treat both as "don't cache".
  _size=$(wc -c < "${_base}.out.tmp" 2>/dev/null || echo 0)
  if [ "$_exit" -ne 124 ] && [ "$_exit" -ne 143 ] && [ "$_size" -lt "$MAX_CACHE_BYTES" ]; then
    mv "${_base}.out.tmp" "${_base}.out" 2>/dev/null
    mv "${_base}.err.tmp" "${_base}.err" 2>/dev/null
    mv "${_base}.rc.tmp" "${_base}.rc" 2>/dev/null
  else
    rm -f "${_base}.out.tmp" "${_base}.err.tmp" "${_base}.rc.tmp"
  fi

  return $_exit
}
