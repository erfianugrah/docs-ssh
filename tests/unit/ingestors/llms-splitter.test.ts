import { describe, it, expect } from "vitest";
import {
  splitLlmsFull,
  splitVercelStyle,
  splitFrontmatterStyle,
  splitHeadingStyle,
  splitSourceLineStyle,
} from "../../../src/ingestors/llms-splitter.js";

describe("splitVercelStyle", () => {
  it("splits a basic vercel-style llms-full.txt", () => {
    const content = [
      "--------------------------------------------------------------------------------",
      'title: "Functions"',
      'description: "Run server-side code."',
      'source: "https://vercel.com/docs/functions"',
      "--------------------------------------------------------------------------------",
      "",
      "# Functions",
      "",
      "Run server-side code on Vercel.",
      "",
      "--------------------------------------------------------------------------------",
      'title: "Edge Functions"',
      'description: "Run at the edge."',
      'source: "https://vercel.com/docs/functions/edge"',
      "--------------------------------------------------------------------------------",
      "",
      "# Edge Functions",
      "",
      "Deploy functions to the edge network.",
    ].join("\n");

    const pages = splitVercelStyle(content, "https://vercel.com/docs/");
    expect(pages.size).toBe(2);
    expect(pages.has("functions.md")).toBe(true);
    expect(pages.has("functions/edge.md")).toBe(true);
    expect(pages.get("functions.md")).toContain("# Functions");
    expect(pages.get("functions/edge.md")).toContain("Deploy functions");
  });

  it("handles source URL matching the base URL exactly", () => {
    const content = [
      "--------------------------------------------------------------------------------",
      'title: "Docs Home"',
      'source: "https://vercel.com/docs/"',
      "--------------------------------------------------------------------------------",
      "",
      "# Welcome",
    ].join("\n");

    const pages = splitVercelStyle(content, "https://vercel.com/docs/");
    expect(pages.size).toBe(1);
    expect(pages.has("index.md")).toBe(true);
  });

  it("returns empty map for content with no separators", () => {
    const pages = splitVercelStyle("just some text", "https://example.com/");
    expect(pages.size).toBe(0);
  });

  it("skips metadata blocks without source", () => {
    const content = [
      "--------------------------------------------------------------------------------",
      'title: "Orphan"',
      "--------------------------------------------------------------------------------",
      "",
      "# Orphan content",
    ].join("\n");

    const pages = splitVercelStyle(content, "https://example.com/");
    expect(pages.size).toBe(0);
  });

  it("injects H1 from title metadata when content doesn't already start with one", () => {
    // Defensive: if Vercel ever drops the inline '# Title' from content
    // blocks, titles would vanish. Inject the title as an H1 prefix
    // when missing so downstream readers always have a heading.
    const content = [
      "--------------------------------------------------------------------------------",
      'title: "Functions"',
      'source: "https://vercel.com/docs/functions"',
      "--------------------------------------------------------------------------------",
      "",
      "Run server-side code on Vercel. (no inline heading)",
    ].join("\n");

    const pages = splitVercelStyle(content, "https://vercel.com/docs/");
    const fn = pages.get("functions.md");
    expect(fn).toBeDefined();
    expect(fn!.startsWith("# Functions")).toBe(true);
    expect(fn).toContain("Run server-side code");
  });

  it("does not duplicate H1 when content already has one matching the title", () => {
    // Current Vercel format includes '# Title' in the content body. We
    // must not prepend a second '# Title' — otherwise we'd double the
    // heading on every page.
    const content = [
      "--------------------------------------------------------------------------------",
      'title: "Functions"',
      'source: "https://vercel.com/docs/functions"',
      "--------------------------------------------------------------------------------",
      "",
      "# Functions",
      "",
      "Content here.",
    ].join("\n");

    const pages = splitVercelStyle(content, "https://vercel.com/docs/");
    const fn = pages.get("functions.md")!;
    // Exactly one H1 line starting with "# "
    const h1Lines = fn.split("\n").filter((l) => /^# /.test(l));
    expect(h1Lines).toHaveLength(1);
  });
});

describe("splitFrontmatterStyle (dedup stability)", () => {
  it("dedup suffix reflects page index, not the mutating map size", () => {
    // Reproduces the stability concern: a page with empty body is
    // skipped (see `if (!pageContent || !title) continue`), which
    // keeps idx advancing but leaves pages.size unchanged. The
    // collision suffix must not shift in response — it should track
    // the page's own idx so adding or removing unrelated empty blocks
    // earlier in the file doesn't rename downstream collision pages.
    //
    // Sequence: A(idx=0), B(idx=1), [EMPTY skipped](idx=2), A(idx=3)
    // With pages.size-based suffix: second A becomes 'a-2.md'
    // (pages.size=2 at that point).
    // With idx-based suffix: second A becomes 'a-3.md' (idx=3),
    // stable regardless of whether the empty block existed.
    const content = [
      "---\ntitle: A\n---\n\nA1 content.\n\n",
      "---\ntitle: B\n---\n\nB content.\n\n",
      "---\ntitle: Skipped\n---\n\n", // no body → skipped
      "---\ntitle: A\n---\n\nA2 content.",
    ].join("");

    const pages = splitFrontmatterStyle(content, "https://example.com/");
    expect(pages.has("a.md")).toBe(true);
    expect(pages.has("b.md")).toBe(true);
    // idx-based suffix: a-3.md (page was at idx=3). Stable across
    // additions/removals of earlier skipped blocks.
    expect(pages.has("a-3.md")).toBe(true);
    expect(pages.size).toBe(3);
  });
});

describe("splitFrontmatterStyle", () => {
  it("splits a basic cloudflare-style llms-full.txt", () => {
    const content = [
      "---",
      "title: Workers",
      "description: Build serverless apps.",
      "---",
      "",
      "# Workers",
      "",
      "Build and deploy serverless applications.",
      "",
      "---",
      "title: KV",
      "description: Key-value storage.",
      "---",
      "",
      "# KV",
      "",
      "Global low-latency key-value storage.",
    ].join("\n");

    const pages = splitFrontmatterStyle(content, "https://developers.cloudflare.com/");
    expect(pages.size).toBe(2);
    expect(pages.has("workers.md")).toBe(true);
    expect(pages.has("kv.md")).toBe(true);
    expect(pages.get("workers.md")).toContain("Build and deploy");
    expect(pages.get("kv.md")).toContain("key-value storage");
  });

  it("slugifies titles correctly", () => {
    const content = [
      "---",
      "title: Argo Smart Routing",
      "---",
      "",
      "Content here.",
    ].join("\n");

    const pages = splitFrontmatterStyle(content, "https://example.com/");
    expect(pages.has("argo-smart-routing.md")).toBe(true);
  });

  it("strips quotes from titles", () => {
    const content = [
      "---",
      'title: "Quoted Title"',
      "---",
      "",
      "Content.",
    ].join("\n");

    const pages = splitFrontmatterStyle(content, "https://example.com/");
    expect(pages.has("quoted-title.md")).toBe(true);
  });

  it("returns empty map for content without frontmatter", () => {
    const pages = splitFrontmatterStyle("just plain text\nno frontmatter here", "https://x.com/");
    expect(pages.size).toBe(0);
  });

  it("handles frontmatter with extra fields", () => {
    const content = [
      "---",
      "title: Page One",
      "description: Desc.",
      "image: https://example.com/img.png",
      "sidebar_position: 1",
      "---",
      "",
      "# Page One",
      "",
      "Content of page one.",
    ].join("\n");

    const pages = splitFrontmatterStyle(content, "https://example.com/");
    expect(pages.size).toBe(1);
    expect(pages.get("page-one.md")).toContain("Content of page one");
  });

  it("does not confuse markdown horizontal rules with frontmatter", () => {
    const content = [
      "---",
      "title: Page",
      "---",
      "",
      "# Page",
      "",
      "Some text above the rule.",
      "",
      "---",
      "",
      "Some text below the rule.",
      // No second frontmatter — that --- is an <hr>
    ].join("\n");

    // This is tricky: a lone --- in content could be confused with frontmatter.
    // The splitter should only match --- followed by key: value lines.
    const pages = splitFrontmatterStyle(content, "https://example.com/");
    // It should produce 1 page. The content --- is ambiguous, but since
    // there's no title: after it, it shouldn't start a new page.
    expect(pages.size).toBe(1);
    expect(pages.get("page.md")).toContain("Some text above the rule");
  });
});

describe("splitFrontmatterStyle — real-world patterns", () => {
  it("handles CF-style content with --- HRs and JSON blocks between pages", () => {
    // This mirrors the actual Cloudflare llms-full.txt structure
    const content = [
      "---",
      "title: Argo Smart Routing",
      "description: Speed up traffic.",
      "---",
      "",
      "# Argo Smart Routing",
      "",
      "Speed up your global traffic.",
      "",
      "---",
      "",
      "## Features",
      "",
      "Argo includes analytics.",
      "",
      "---",
      "",
      "## Related products",
      "",
      "```json",
      '{"@context":"https://schema.org"}',
      "```",
      "",
      "---",
      "",
      "---",
      "title: Get started",
      "description: Learn how to enable Argo.",
      "---",
      "",
      "# Get started",
      "",
      "Enable Argo in the dashboard.",
    ].join("\n");

    const pages = splitFrontmatterStyle(content, "https://developers.cloudflare.com/");
    expect(pages.size).toBe(2);
    expect(pages.has("argo-smart-routing.md")).toBe(true);
    expect(pages.has("get-started.md")).toBe(true);
    expect(pages.get("argo-smart-routing.md")).toContain("Speed up your global traffic");
    expect(pages.get("argo-smart-routing.md")).toContain("## Features");
    expect(pages.get("get-started.md")).toContain("Enable Argo");
  });
});

describe("splitHeadingStyle", () => {
  it("splits continuous document on top-level headings", () => {
    const content = [
      "# Why Astro?",
      "",
      "Astro is an all-in-one web framework.",
      "",
      "# Getting Started",
      "",
      "Install Astro with npm.",
      "",
      "# Components",
      "",
      "Astro components use .astro syntax.",
    ].join("\n");

    const pages = splitHeadingStyle(content);
    expect(pages.size).toBe(3);
    expect(pages.has("why-astro.md")).toBe(true);
    expect(pages.has("getting-started.md")).toBe(true);
    expect(pages.has("components.md")).toBe(true);
    expect(pages.get("why-astro.md")).toContain("all-in-one web framework");
    expect(pages.get("getting-started.md")).toContain("Install Astro");
  });

  it("preserves heading in page content", () => {
    const content = "# My Page\n\nContent here.";
    const pages = splitHeadingStyle(content);
    expect(pages.get("my-page.md")).toContain("# My Page");
  });

  it("does not split on ## subheadings", () => {
    const content = [
      "# Page One",
      "",
      "Intro.",
      "",
      "## Subsection",
      "",
      "More content.",
    ].join("\n");

    const pages = splitHeadingStyle(content);
    expect(pages.size).toBe(1);
    expect(pages.get("page-one.md")).toContain("## Subsection");
  });

  it("handles duplicate heading titles with suffix", () => {
    const content = [
      "# Overview",
      "",
      "First overview.",
      "",
      "# Overview",
      "",
      "Second overview.",
    ].join("\n");

    const pages = splitHeadingStyle(content);
    expect(pages.size).toBe(2);
  });

  it("returns empty map for content with no headings", () => {
    const pages = splitHeadingStyle("just plain text\nno headings");
    expect(pages.size).toBe(0);
  });
});

describe("splitLlmsFull (auto-detect)", () => {
  it("detects Vercel style when source: metadata is present between long dashes", () => {
    const content = [
      "--------------------------------------------------------------------------------",
      'title: "Test"',
      'source: "https://vercel.com/docs/test"',
      "--------------------------------------------------------------------------------",
      "",
      "# Test content",
    ].join("\n");

    const pages = splitLlmsFull(content, "https://vercel.com/docs/");
    expect(pages.size).toBe(1);
    expect(pages.has("test.md")).toBe(true);
  });

  it("detects Cloudflare style when only YAML frontmatter is present", () => {
    const content = [
      "---",
      "title: Workers",
      "description: Serverless.",
      "---",
      "",
      "# Workers",
      "",
      "Build serverless apps.",
    ].join("\n");

    const pages = splitLlmsFull(content, "https://developers.cloudflare.com/");
    expect(pages.size).toBe(1);
    expect(pages.has("workers.md")).toBe(true);
  });

  it("falls back to heading style for continuous documents without metadata", () => {
    const content = [
      "# Why Astro?",
      "",
      "Astro is great.",
      "",
      "# Getting Started",
      "",
      "Install with npm.",
      "",
      "# Islands",
      "",
      "Island architecture.",
    ].join("\n");

    // No frontmatter, no Vercel separators — should use heading style
    const pages = splitLlmsFull(content, "https://docs.astro.build/");
    expect(pages.size).toBe(3);
    expect(pages.has("why-astro.md")).toBe(true);
  });

  it("does not misdetect CF content with long dashes as Vercel style", () => {
    // Cloudflare docs can contain long dash lines in markdown content
    // but they won't have source: metadata after them
    const content = [
      "---",
      "title: Page A",
      "---",
      "",
      "# Page A",
      "",
      "Some content with a divider:",
      "",
      "------------------------------------------------------------",
      "",
      "More content after the divider.",
      "",
      "---",
      "title: Page B",
      "---",
      "",
      "# Page B",
      "",
      "Second page.",
    ].join("\n");

    const pages = splitLlmsFull(content, "https://example.com/");
    expect(pages.size).toBe(2);
    expect(pages.has("page-a.md")).toBe(true);
    expect(pages.has("page-b.md")).toBe(true);
    // Page A should include the divider content, not split on it
    expect(pages.get("page-a.md")).toContain("content with a divider");
    expect(pages.get("page-a.md")).toContain("More content after the divider");
  });
});

describe("splitSourceLineStyle (Mintlify)", () => {
  const page = (title: string, url: string, body: string) => `# ${title}\nSource: ${url}\n\n${body}\n\n`;
  const doc =
    page("Billing", "https://docs.fly.io/about/billing", "## Overview\n\nMonthly per org.") +
    page(
      "Launch",
      "https://docs.fly.io/getting-started/launch",
      "Run this:\n\n```sh\n# not a page boundary\nfly launch\n```",
    ) +
    page("Home", "https://docs.fly.io/", "Welcome.");

  it("splits on H1 + Source pairs and paths pages by their URL", () => {
    const pages = splitSourceLineStyle(doc, "https://docs.fly.io/");
    expect([...pages.keys()]).toEqual(["about/billing.md", "getting-started/launch.md", "index.md"]);
  });

  it("keeps the H1, drops the Source line, and does not split on # inside code", () => {
    const launch = splitSourceLineStyle(doc, "https://docs.fly.io/").get("getting-started/launch.md")!;
    expect(launch.startsWith("# Launch\n")).toBe(true);
    expect(launch).not.toContain("Source:");
    expect(launch).toContain("# not a page boundary\nfly launch");
  });

  it("falls back to the URL path when the Source host differs from baseUrl", () => {
    const pages = splitSourceLineStyle(page("Arch", "https://www.paradedb.com/docs/concepts/architecture", "x"), "https://docs.paradedb.com/");
    expect([...pages.keys()]).toEqual(["docs/concepts/architecture.md"]);
  });

  it("records per-page origin URLs", () => {
    const origins = new Map<string, string>();
    splitSourceLineStyle(doc, "https://docs.fly.io/", origins);
    expect(origins.get("about/billing.md")).toBe("https://docs.fly.io/about/billing");
  });

  it("is auto-detected by splitLlmsFull", () => {
    const many = Array.from({ length: 25 }, (_, i) => page(`P${i}`, `https://docs.fly.io/p/${i}`, "body")).join("");
    const origins = new Map<string, string>();
    const pages = splitLlmsFull(many, "https://docs.fly.io/", origins);
    expect(pages.size).toBe(25);
    expect(pages.has("p/7.md")).toBe(true);
    expect(origins.get("p/7.md")).toBe("https://docs.fly.io/p/7");
  });
});

describe("per-page origin URLs from llms-full markers", () => {
  it("frontmatter url: field (nextjs)", () => {
    const origins = new Map<string, string>();
    const content = [
      "---", "title: Getting Started", 'url: "https://nextjs.org/docs/app/getting-started"', "---", "", "Body one.", "",
      "---", "title: Glossary", 'url: "https://nextjs.org/docs/app/glossary"', "---", "", "Body two.",
    ].join("\n");
    splitFrontmatterStyle(content, "https://nextjs.org/docs/", origins);
    expect(origins.get("getting-started.md")).toBe("https://nextjs.org/docs/app/getting-started");
    expect(origins.get("glossary.md")).toBe("https://nextjs.org/docs/app/glossary");
  });

  it("View as Markdown link in the body (cloudflare), index.md stripped", () => {
    const origins = new Map<string, string>();
    const content = [
      "---", "title: Argo Smart Routing", "---", "",
      "# Argo Smart Routing", "",
      "Last updated|Copy as Markdown| [View as Markdown](https://developers.cloudflare.com/argo-smart-routing/index.md)", "",
      "Body, which links [elsewhere](https://developers.cloudflare.com/other/index.md).",
      "---", "title: No Marker", "---", "", "Plain body.",
    ].join("\n");
    splitFrontmatterStyle(content, "https://developers.cloudflare.com/", origins);
    expect(origins.get("argo-smart-routing.md")).toBe("https://developers.cloudflare.com/argo-smart-routing/");
    expect(origins.has("no-marker.md")).toBe(false);
  });

  it("frontmatter image at <page URL>/og.png (cloudflare since 2026-11), a site-wide image ignored", () => {
    const origins = new Map<string, string>();
    const page = (title: string, image: string) => ["---", `title: ${title}`, `image: ${image}`, "---", "", `# ${title}`, "", "Body.", ""];
    const content = [
      ...page("Limits", "https://developers.cloudflare.com/workers/platform/limits/og.png?v=af13db92b736f112"),
      ...page("Limits", "https://developers.cloudflare.com/hyperdrive/platform/limits/og.png?v=0"),
      ...page("Site Wide", "https://developers.cloudflare.com/og.png"),
      ...page("Other Image", "https://developers.cloudflare.com/workers/cover.png"),
    ].join("\n");
    const pages = splitFrontmatterStyle(content, "https://developers.cloudflare.com/", origins);
    expect([...pages.keys()]).toEqual(["limits.md", "limits-hyperdrive-platform.md", "site-wide.md", "other-image.md"]);
    expect([...origins]).toEqual([
      ["limits.md", "https://developers.cloudflare.com/workers/platform/limits/"],
      ["limits-hyperdrive-platform.md", "https://developers.cloudflare.com/hyperdrive/platform/limits/"],
    ]);
  });

  it("url-only frontmatter before a heading (vitest, bitwarden); block not left in the previous page", () => {
    const origins = new Map<string, string>();
    const content = [
      "---", "url: /config.md", "---", "", "# Configuring Vitest", "", "Config body.", "", "---", "",
      "---", "URL: https://vitest.dev/config/include/", "---", "# include", "", "Include body.",
    ].join("\n");
    const pages = splitHeadingStyle(content, "https://vitest.dev/", origins);
    expect(origins.get("configuring-vitest.md")).toBe("https://vitest.dev/config");
    expect(origins.get("include.md")).toBe("https://vitest.dev/config/include/");
    expect(pages.get("configuring-vitest.md")).not.toContain("include/");
  });

  it("URL: line just after the heading (deno)", () => {
    const origins = new Map<string, string>();
    const content = [
      "# Acceptable use policy", "", "> What counts.", "", "URL: https://docs.deno.com/deploy/acceptable_use_policy", "", "Body.",
      "# No URL page", "", "Body without one.",
    ].join("\n");
    splitHeadingStyle(content, "https://docs.deno.com/", origins);
    expect(origins.get("acceptable-use-policy.md")).toBe("https://docs.deno.com/deploy/acceptable_use_policy");
    expect(origins.has("no-url-page.md")).toBe(false);
  });

  it("splitLlmsFull only reports origins for the split it returns", () => {
    const origins = new Map<string, string>();
    const pages = Array.from({ length: 25 }, (_, i) =>
      ["---", `title: Page ${i}`, `url: "https://example.com/docs/p${i}"`, "---", "", `# Heading ${i}`, "", "Body."].join("\n"),
    ).join("\n");
    const out = splitLlmsFull(pages, "https://example.com/docs/", origins);
    expect(out.has("page-3.md")).toBe(true);
    expect([...origins.keys()].every((k) => out.has(k))).toBe(true);
    expect(origins.get("page-3.md")).toBe("https://example.com/docs/p3");
  });
});

describe("duplicate titles take their name from the page URL", () => {
  const fm = (title: string, url: string, body: string) =>
    `---\ntitle: ${title}\nurl: ${url}\n---\n\n${body}\n\n`;

  it("frontmatter style: a duplicate is named from its URL path, not its position", () => {
    const content = [
      fm("Limits", "https://developers.cloudflare.com/workers/platform/limits/", "Workers limits."),
      fm("Overview", "https://developers.cloudflare.com/r2/", "R2."),
      fm("Limits", "https://developers.cloudflare.com/hyperdrive/platform/limits/", "Hyperdrive limits."),
    ].join("");
    const pages = splitFrontmatterStyle(content, "https://developers.cloudflare.com/");
    expect(pages.has("limits.md")).toBe(true);
    expect(pages.get("limits-hyperdrive-platform.md")).toContain("Hyperdrive limits.");
  });

  it("frontmatter style: inserting an earlier page does not rename a later duplicate", () => {
    const tail = fm("Limits", "https://developers.cloudflare.com/hyperdrive/platform/limits/", "Hyperdrive limits.");
    const head = fm("Limits", "https://developers.cloudflare.com/workers/platform/limits/", "Workers limits.");
    const before = splitFrontmatterStyle(head + tail, "https://developers.cloudflare.com/");
    const after = splitFrontmatterStyle(
      head + fm("New page", "https://developers.cloudflare.com/new/", "New.") + tail,
      "https://developers.cloudflare.com/",
    );
    const name = (m: Map<string, string>) => [...m].find(([, v]) => v.includes("Hyperdrive limits."))?.[0];
    expect(name(before)).toBe("limits-hyperdrive-platform.md");
    expect(name(after)).toBe(name(before));
  });

  it("frontmatter style: falls back to the index when the URL gives no new name", () => {
    const content = [
      fm("Limits", "https://example.com/limits/", "One."),
      fm("Limits", "https://example.com/limits/", "Two."),
      "---\ntitle: Limits\n---\n\nThree.",
    ].join("");
    const pages = splitFrontmatterStyle(content, "https://example.com/");
    expect([...pages.keys()].sort()).toEqual(["limits-1.md", "limits-2.md", "limits.md"]);
  });

  it("heading style: a duplicate with a URL line is named from it", () => {
    const content = [
      "# Install\n\nURL: https://docs.deno.com/runtime/install\n\nRuntime install.",
      "# Other\n\nOther page.",
      "# Install\n\nURL: https://docs.deno.com/deploy/install\n\nDeploy install.",
    ].join("\n\n");
    const pages = splitHeadingStyle(content, "https://docs.deno.com/");
    expect(pages.has("install.md")).toBe(true);
    expect(pages.get("install-deploy.md")).toContain("Deploy install.");
  });
});

describe("2026-11-07 splitter fixes", () => {
  it("Mintlify: caps an over-long URL segment under the filesystem name limit (open-webui)", () => {
    const long = "a".repeat(300);
    const doc = `# Long\nSource: https://docs.example.com/x/${long}\n\nBody.\n\n# Short\nSource: https://docs.example.com/y\n\nOther.\n`;
    const keys = [...splitSourceLineStyle(doc, "https://docs.example.com/").keys()];
    const seg = keys[0].split("/")[1];
    expect(Buffer.byteLength(seg)).toBeLessThanOrEqual(200);
    expect(seg).toMatch(/^a{180}-[0-9a-f]{8}\.md$/);
    expect(keys[1]).toBe("y.md");
  });

  it("frontmatter: drops the next page's `## title` line and adds an H1 (anthropic)", () => {
    const doc =
      "## First\n\n---\ntitle: First\nurl: https://p.example.com/docs/en/first\n---\n\nBody one.\n\n## Second\n\n" +
      "---\ntitle: Second\nurl: https://p.example.com/docs/en/second\n---\n\nBody two.\n";
    const pages = splitFrontmatterStyle(doc, "https://p.example.com/");
    expect(pages.get("first.md")).toBe("# First\n\nBody one.");
    expect(pages.get("second.md")).toBe("# Second\n\nBody two.");
  });
});

describe("Mintlify variant with a blank line before Source (open-webui)", () => {
  it("splits on `# Title`, blank line, `Source:`", () => {
    const page = (t: string, u: string) => `# ${t}\n\nSource: ${u}\n\nBody of ${t}.\n\n---\n\n`;
    let doc = "# Corpus\n\nEvery page.\n\n---\n\n";
    for (let i = 0; i < 25; i++) doc += page(`P${i}`, `https://docs.openwebui.com/p/${i}/`);
    const origins = new Map<string, string>();
    const pages = splitLlmsFull(doc, "https://docs.openwebui.com", origins);
    expect(pages.size).toBe(25);
    expect(pages.get("p/3.md")).toMatch(/^# P3\n\nBody of P3\./);
    expect(origins.get("p/3.md")).toBe("https://docs.openwebui.com/p/3/");
  });
});
