import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  CAPTURE_TARGETS,
  SEED_COMPLETE_MARKER,
  SEED_DIRNAME,
  originalUrl,
  restoreCaptures,
  type CaptureTarget,
} from "../../../src/application/restore-captures.js";
import { SOURCES } from "../../../src/application/sources.js";

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

const URL_A = "https://web.archive.org/web/2024id_/https://example.org/a/?uri=X:1";
const URL_B = "https://web.archive.org/web/2025id_/https://example.org/b";
const BODY_A = "# A\nfixture a\n";
const BODY_B = "# B\nfixture b\n";

const TARGETS: CaptureTarget[] = [
  { source: "src-one", relPath: "example.org/a/index.md", sha256: sha(BODY_A), archiveUrl: URL_A },
  { source: "src-one", relPath: "example.org/b.md", sha256: sha(BODY_B), archiveUrl: URL_B },
];
const SOURCES_OK = [{ name: "src-one", urls: [URL_A, URL_B] }];
const FETCHED = "2026-12-20T01:02:03.000Z";

let root: string;
let outDir: string;
let workDir: string;

const seedFile = (rel: string) => path.join(workDir, SEED_DIRNAME, "src-one", rel);
const page = (rel: string) => path.join(outDir, "src-one", rel);
const stampPath = () => path.join(outDir, "src-one", ".stamp.json");
const readStamp = () => JSON.parse(fs.readFileSync(stampPath(), "utf-8"));

function put(file: string, body: string) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, body);
}

function writeStamp(extra: Record<string, unknown> = {}) {
  put(
    stampPath(),
    JSON.stringify({ fetchedAt: FETCHED, fileCount: 1, inputHash: "h.1", origins: { "other.md": "https://x/o" }, ...extra }),
  );
}

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "restore-captures-"));
  outDir = path.join(root, "docs");
  workDir = path.join(root, "work");
  put(seedFile("example.org/a/index.md"), BODY_A);
  put(seedFile("example.org/b.md"), BODY_B);
  put(path.join(workDir, SEED_DIRNAME, SEED_COMPLETE_MARKER), "");
  put(page("other.md"), "# other\n");
  writeStamp();
});

afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

const run = (over: Partial<Parameters<typeof restoreCaptures>[0]> = {}) =>
  restoreCaptures({ sources: SOURCES_OK, outDir, workDir, targets: TARGETS, ...over });

describe("restoreCaptures", () => {
  it("restores missing pages and updates origins, fileCount and provenance only", async () => {
    const res = await run();
    expect(res).toEqual({ "src-one": ["example.org/a/index.md", "example.org/b.md"] });
    expect(fs.readFileSync(page("example.org/a/index.md"), "utf-8")).toBe(BODY_A);
    expect(fs.readFileSync(page("example.org/b.md"), "utf-8")).toBe(BODY_B);
    const stamp = readStamp();
    expect(stamp.fetchedAt).toBe(FETCHED);
    expect(stamp.inputHash).toBe("h.1");
    expect(stamp.fileCount).toBe(3);
    expect(stamp.origins).toEqual({
      "other.md": "https://x/o",
      "example.org/a/index.md": "https://example.org/a/?uri=X:1",
      "example.org/b.md": "https://example.org/b",
    });
    expect(stamp.restored.paths).toEqual(["example.org/a/index.md", "example.org/b.md"]);
    expect(fs.readdirSync(path.join(outDir, "src-one")).filter((n) => n.endsWith(".tmp"))).toEqual([]);
  });

  it("is a no-op on a repeated run", async () => {
    await run();
    const before = fs.readFileSync(stampPath(), "utf-8");
    expect(await run()).toEqual({});
    expect(fs.readFileSync(stampPath(), "utf-8")).toBe(before);
  });

  it("does nothing without a complete seed", async () => {
    fs.rmSync(path.join(workDir, SEED_DIRNAME, SEED_COMPLETE_MARKER));
    expect(await run()).toEqual({});
    expect(fs.existsSync(page("example.org/b.md"))).toBe(false);
    expect(await run({ workDir: path.join(root, "missing") })).toEqual({});
  });

  it("skips a page whose seed hash does not match", async () => {
    put(seedFile("example.org/a/index.md"), "tampered");
    expect(await run()).toEqual({ "src-one": ["example.org/b.md"] });
    expect(fs.existsSync(page("example.org/a/index.md"))).toBe(false);
    expect(readStamp().origins["example.org/a/index.md"]).toBeUndefined();
  });

  it("skips when the source now pins a different URL", async () => {
    const changed = [{ name: "src-one", urls: [URL_A.replace("2024", "2023"), URL_B] }];
    expect(await run({ sources: changed })).toEqual({ "src-one": ["example.org/b.md"] });
    expect(fs.existsSync(page("example.org/a/index.md"))).toBe(false);
  });

  it("skips unselected or missing sources", async () => {
    expect(await run({ sources: [{ name: "other", urls: [URL_A] }] })).toEqual({});
    expect(await run({ sources: [] })).toEqual({});
    expect(fs.existsSync(page("example.org/b.md"))).toBe(false);
  });

  it("requires an existing stamp with a valid fetchedAt", async () => {
    fs.rmSync(stampPath());
    expect(await run()).toEqual({});
    writeStamp({ fetchedAt: "not a date" });
    expect(await run()).toEqual({});
    put(stampPath(), "{broken");
    expect(await run()).toEqual({});
    fs.rmSync(path.join(outDir, "src-one"), { recursive: true });
    expect(await run()).toEqual({});
    expect(fs.existsSync(path.join(outDir, "src-one"))).toBe(false);
  });

  it("never overwrites an existing page", async () => {
    put(page("example.org/a/index.md"), "# live fetch, newer\n");
    expect(await run()).toEqual({ "src-one": ["example.org/b.md"] });
    expect(fs.readFileSync(page("example.org/a/index.md"), "utf-8")).toBe("# live fetch, newer\n");
  });

  it("ignores a seed file that is a symlink or a target with unsafe path", async () => {
    fs.rmSync(seedFile("example.org/b.md"));
    fs.symlinkSync(seedFile("example.org/a/index.md"), seedFile("example.org/b.md"));
    const evil: CaptureTarget = { ...TARGETS[0], relPath: "../escape.md" };
    const res = await run({ targets: [TARGETS[1], evil] });
    expect(res).toEqual({});
    expect(fs.existsSync(path.join(outDir, "escape.md"))).toBe(false);
  });
});

describe("default targets", () => {
  it("name the five pinned captures still configured in sources.ts", () => {
    expect(CAPTURE_TARGETS).toHaveLength(5);
    for (const t of CAPTURE_TARGETS) {
      const src = SOURCES.find((s) => s.name === t.source);
      expect(src?.urls).toContain(t.archiveUrl);
      expect(t.sha256).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it("derive the original URL, keeping the EU query string", () => {
    const eu = CAPTURE_TARGETS.find((t) => t.relPath.startsWith("eur-lex"))!;
    expect(originalUrl(eu.archiveUrl)).toBe(
      "https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32016R0679",
    );
    expect(originalUrl("https://example.org/x")).toBeNull();
  });
});
