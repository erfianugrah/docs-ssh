/** A Wayback raw capture pinned to a timestamp: immutable content. */
export function isPinnedCapture(url: string): boolean {
  return /^https:\/\/web\.archive\.org\/web\/\d{14}id_\//.test(url);
}

/**
 * True when a source is nothing but pinned captures and `files` covers them
 * all: that copy cannot go stale. Asking for 16 such sources every night only
 * fed archive.org's rate limit.
 */
export function isCompleteCapture(source: { readonly urls?: readonly string[] }, files: number): boolean {
  const urls = source.urls ?? [];
  return urls.length > 0 && files >= urls.length && urls.every(isPinnedCapture);
}
