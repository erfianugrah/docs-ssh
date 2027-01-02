import { describe, it, expect, vi, afterEach } from "vitest";
import { UpdateDocSets, allFailed, type SourceResult } from "../../../src/application/UpdateDocSets.js";
import { DocFile } from "../../../src/domain/DocFile.js";
import { DocSet } from "../../../src/domain/DocSet.js";
import { DocSource, type DocSourceConfig } from "../../../src/domain/DocSource.js";
import type { DocIngestor } from "../../../src/domain/DocIngestor.js";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import * as os from "node:os";

/** Per-source refetch: a changed entry or changed code beats the trust window. */

const HOUR_MS = 3_600_000;
const FETCHED_AT = () => new Date(Date.now() - HOUR_MS).toISOString();

const tmpDirs: string[] = [];
afterEach(async () => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  for (const dir of tmpDirs.splice(0)) await fs.rm(dir, { recursive: true, force: true });
});

interface Setup {
  stamp?: Record<string, unknown>;
  current?: string;
  source?: Partial<DocSourceConfig>;
  floor?: number;
  fail?: boolean;
}

/** One cached source with a stamp inside the window and an unverifiable remote. */
async function run({ stamp, current = "entry1.code1", source: extra, floor, fail }: Setup) {
  const outDir = await fs.mkdtemp(path.join(os.tmpdir(), "uds-refetch-"));
  tmpDirs.push(outDir);
  const source = new DocSource({ name: "s", type: "http", format: "markdown", url: "https://example.com/", ...extra });
  const stampPath = path.join(outDir, "s", ".stamp.json");
  await fs.mkdir(path.dirname(stampPath), { recursive: true });
  await fs.writeFile(path.join(outDir, "s", "old.md"), "# Old");
  const before = stamp ? JSON.stringify(stamp) : undefined;
  if (before) await fs.writeFile(stampPath, before);

  vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 200 })));
  const ingest = vi.fn(async () => {
    if (fail) throw new Error("upstream down");
    return new DocSet(source, new Map([["new.md", new DocFile("new.md", "# New")]]));
  });
  const ingestor: DocIngestor = { name: "Counting", supports: () => true, ingest };
  const logs: string[] = [];
  vi.spyOn(console, "log").mockImplementation((...args: unknown[]) => {
    logs.push(args.map(String).join(" "));
  });

  const results = await new UpdateDocSets({
    sources: [source],
    ingestors: [ingestor],
    normalisers: [],
    outDir,
    workDir: outDir,
    maxAge: 129_600,
    floors: floor === undefined ? undefined : { s: floor },
    inputHash: () => current,
  }).run();

  return {
    status: results[0].status,
    fetched: ingest.mock.calls.length > 0,
    logs: logs.filter((l) => l.includes("refetch:")),
    before,
    after: await fs.readFile(stampPath, "utf-8"),
    files: (await fs.readdir(path.join(outDir, "s"))).filter((f) => f.endsWith(".md")),
  };
}

const stamp = (extra: Record<string, unknown> = {}) => ({
  fetchedAt: FETCHED_AT(),
  fileCount: 1,
  inputHash: "entry1.code1",
  ...extra,
});

describe("per-source refetch", () => {
  it("refetches when the entry changed, and stores the new hash", async () => {
    const r = await run({ stamp: stamp(), current: "entry2.code1" });
    expect(r.fetched).toBe(true);
    expect(r.logs).toEqual(["[s] refetch: entry changed"]);
    expect(JSON.parse(r.after).inputHash).toBe("entry2.code1");
  });

  it("refetches when the code changed", async () => {
    const r = await run({ stamp: stamp(), current: "entry1.code2" });
    expect(r.fetched).toBe(true);
    expect(r.logs).toEqual(["[s] refetch: code changed"]);
  });

  it("skips when neither changed, leaving the stamp alone", async () => {
    const r = await run({ stamp: stamp() });
    expect(r.status).toBe("skipped");
    expect(r.after).toBe(r.before);
    expect(r.logs).toEqual([]);
  });

  it("backfills a stamp without a hash and changes nothing else", async () => {
    const old = stamp({ inputHash: undefined, etag: "abc", origins: { "old.md": "https://example.com/old" } });
    const r = await run({ stamp: old });
    expect(r.status).toBe("skipped");
    expect(JSON.parse(r.after)).toEqual({ ...JSON.parse(r.before!), inputHash: "entry1.code1" });
  });

  it("stores the hash on a first fetch", async () => {
    const r = await run({});
    expect(JSON.parse(r.after).inputHash).toBe("entry1.code1");
  });

  it("lets minRefetchSeconds win over a changed hash and a short copy", async () => {
    const r = await run({
      stamp: stamp(),
      current: "entry2.code2",
      source: { minRefetchSeconds: 86_400 },
      floor: 5,
    });
    expect(r.status).toBe("skipped");
    expect(r.after).toBe(r.before);
  });

  it("refetches a copy below the floor", async () => {
    const r = await run({ stamp: stamp({ fileCount: 1 }), floor: 2 });
    expect(r.fetched).toBe(true);
    expect(r.logs).toEqual(["[s] refetch: 1 files, floor is 2"]);
  });

  it("trusts a copy that meets the floor", async () => {
    const r = await run({ stamp: stamp({ fileCount: 2 }), floor: 2 });
    expect(r.fetched).toBe(false);
  });

  describe("pinned archive captures", () => {
    const capture = (page: string) => `https://web.archive.org/web/20240621203022id_/https://example.com/${page}`;
    const old = (extra: Record<string, unknown> = {}) =>
      stamp({ fetchedAt: new Date(Date.now() - 400 * 24 * HOUR_MS).toISOString(), fileCount: 2, ...extra });
    const source = { urls: [capture("a"), capture("b")] };

    it("keeps a complete set whatever its age", async () => {
      const r = await run({ stamp: old(), source });
      expect(r.status).toBe("skipped");
      expect(r.after).toBe(r.before);
    });

    it("refetches an incomplete set, a changed entry and a set with a live page", async () => {
      expect((await run({ stamp: old({ fileCount: 1 }), source })).fetched).toBe(true);
      expect((await run({ stamp: old(), source, current: "entry2.code1" })).fetched).toBe(true);
      const mixed = { urls: [capture("a"), "https://example.com/b"] };
      expect((await run({ stamp: old(), source: mixed })).fetched).toBe(true);
    });
  });

  it("keeps the stamp and files when the refetch fails", async () => {
    const r = await run({ stamp: stamp(), current: "entry2.code1", fail: true });
    expect(r.status).toBe("error");
    expect(r.after).toBe(r.before);
    expect(r.files).toEqual(["old.md"]);
  });

  it("stops the run before any fetch when a hash cannot be computed", async () => {
    const ingest = vi.fn();
    const update = new UpdateDocSets({
      sources: [new DocSource({ name: "s", type: "git", format: "markdown", url: "https://example.com/r.git" })],
      ingestors: [{ name: "x", supports: () => true, ingest }],
      normalisers: [],
      outDir: "/nonexistent",
      workDir: "/nonexistent",
      inputHash: () => {
        throw new Error("cannot resolve ./missing.js");
      },
    });
    await expect(update.run()).rejects.toThrow("cannot resolve");
    expect(ingest).not.toHaveBeenCalled();
  });
});

describe("allFailed", () => {
  const r = (status: SourceResult["status"]) => ({ source: status, status });

  it("is true only when no source was updated or cached", () => {
    expect(allFailed([r("error"), r("error")])).toBe(true);
    expect(allFailed([r("error"), r("skipped")])).toBe(false);
    expect(allFailed([r("error"), r("ok")])).toBe(false);
    expect(allFailed([r("skipped")])).toBe(false);
  });
});
