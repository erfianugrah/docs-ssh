import { describe, it, expect, vi, afterEach } from "vitest";
import { extractRssLinks } from "../../../../src/ingestors/discovery/rss.js";
import { discover } from "../../../../src/ingestors/discovery/index.js";
import { DocSource } from "../../../../src/domain/DocSource.js";

describe("rss extractRssLinks", () => {
  it("returns absolute item links and ignores the channel link", () => {
    const xml = `<rss><channel><link>https://ex.org/</link>
      <item><link>https://ex.org/a/</link></item>
      <item><link><![CDATA[ https://ex.org/b ]]></link></item></channel></rss>`;
    expect(extractRssLinks(xml, "https://ex.org/feed.xml")).toEqual([
      "https://ex.org/a/",
      "https://ex.org/b",
    ]);
  });

  it("resolves relative item links against the feed URL (Hugo tag feeds, greatscottgadgets.com)", () => {
    const xml = `<rss><channel><link>/tags/cynthion/</link>
      <item><link>/2024/09-16-cynthion-is-here/</link></item>
      <item><link>2025/x/</link></item></channel></rss>`;
    expect(extractRssLinks(xml, "https://greatscottgadgets.com/tags/cynthion/index.xml")).toEqual([
      "https://greatscottgadgets.com/2024/09-16-cynthion-is-here/",
      "https://greatscottgadgets.com/tags/cynthion/2025/x/",
    ]);
  });

  it("drops links that are not http(s) after resolution", () => {
    const xml = `<item><link>mailto:a@b.c</link></item><item><link>javascript:x</link></item>`;
    expect(extractRssLinks(xml, "https://ex.org/feed.xml")).toEqual([]);
  });

  it("reads Atom entries (vercel.com/atom): the alternate link, not self or the feed link", () => {
    const xml = `<feed><link href="https://vercel.com/atom" rel="self"/><link href="https://vercel.com/" />
      <entry><id>x</id><link href="https://vercel.com/changelog/a"/></entry>
      <entry><link rel="self" href="https://vercel.com/s"/><link rel="alternate" href="/blog/b"></link></entry></feed>`;
    expect(extractRssLinks(xml, "https://vercel.com/atom")).toEqual([
      "https://vercel.com/changelog/a",
      "https://vercel.com/blog/b",
    ]);
  });
});

describe("rss discover", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reads each of several space-separated feeds (varnish section feeds)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const section = new URL(url).pathname.split("/")[1];
        return new Response(`<item><link>/${section}/page/</link></item><item><link>/shared/</link></item>`);
      }),
    );
    const source = new DocSource({
      name: "x",
      type: "http",
      format: "html",
      url: "https://ex.org/",
      discovery: "rss",
      discoveryUrl: "https://ex.org/a/index.xml https://ex.org/b/index.xml",
    });

    expect(await discover(source)).toEqual([
      "https://ex.org/a/page/",
      "https://ex.org/shared/",
      "https://ex.org/b/page/",
    ]);
  });
});
