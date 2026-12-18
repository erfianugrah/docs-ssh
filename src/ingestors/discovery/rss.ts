/**
 * RSS feed discovery. Extracts page URLs from `<link>` elements inside
 * `<item>` blocks only; the top-level channel `<link>` (the feed's own
 * homepage) is ignored on purpose. Relative links (Hugo tag feeds such as
 * greatscottgadgets.com/tags/<tag>/index.xml emit root-relative ones) are
 * resolved against the feed URL; anything that is not http(s) afterwards is
 * dropped. Atom feeds (`<entry>` with `<link href="..."/>`) are read too; a
 * `rel` other than "alternate" (self, edit) is skipped.
 */
import { BULK_RETRIES, fetchWithRetry } from "../http-client.js";

export function extractRssLinks(xml: string, feedUrl: string): string[] {
  const urls: string[] = [];
  const itemRegex = /<(item|entry)>([\s\S]*?)<\/\1>/g;
  const linkRegex = /<link>\s*(?:<!\[CDATA\[)?\s*([^\s<\]]+?)\s*(?:\]\]>)?\s*<\/link>/;
  const atomLinkRegex = /<link\b([^>]*?)\/?>/g;
  let match;
  while ((match = itemRegex.exec(xml)) !== null) {
    let href = match[2].match(linkRegex)?.[1];
    if (!href && match[1] === "entry") {
      for (const l of match[2].matchAll(atomLinkRegex)) {
        const rel = /\brel="([^"]*)"/.exec(l[1])?.[1];
        const h = /\bhref="([^"]*)"/.exec(l[1])?.[1];
        if (h && (!rel || rel === "alternate")) {
          href = h;
          break;
        }
      }
    }
    if (!href) continue;
    let resolved: URL;
    try {
      resolved = new URL(href, feedUrl);
    } catch {
      continue;
    }
    if (resolved.protocol === "http:" || resolved.protocol === "https:") {
      urls.push(resolved.href);
    }
  }
  return urls;
}

export async function discoverFromRss(rssUrl: string): Promise<string[]> {
  const res = await fetchWithRetry(rssUrl, BULK_RETRIES);
  if (!res.ok) throw new Error(`Failed to fetch RSS ${rssUrl}: HTTP ${res.status}`);
  return extractRssLinks(await res.text(), rssUrl);
}
