import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, it, expect } from "vitest";
import {
  MAX_BAD_SOURCES,
  checkDocsTree,
  countDocsTree,
  decideGate,
  findDocsProblems,
  parseMaxBad,
  removeEmptySources,
} from "../../../src/ci/docs-gate.js";

describe("checkDocsTree", () => {
  const names = ["a", "b", "c-api"];
  const ok = { a: 10, b: 5, "c-api": 3 };

  it("passes a complete tree", () => {
    expect(checkDocsTree({ counts: ok, sourceNames: names, floors: {}, overviews: {}, apiSources: [] })).toEqual([]);
  });

  it("flags a source missing from the tree", () => {
    const { b: _b, ...counts } = ok;
    expect(checkDocsTree({ counts, sourceNames: names, floors: {}, overviews: {}, apiSources: [] })).toEqual([
      "b: missing (no docs/b directory)",
    ]);
  });

  it("flags an empty source", () => {
    expect(
      checkDocsTree({ counts: { ...ok, a: 0 }, sourceNames: names, floors: {}, overviews: {}, apiSources: [] }),
    ).toEqual(["a: 0 files"]);
  });

  it("flags a source below its floor", () => {
    expect(
      checkDocsTree({ counts: ok, sourceNames: names, floors: { a: 100 }, overviews: {}, apiSources: [] }),
    ).toEqual(["a: 10 files, floor is 100"]);
  });

  it("ignores floors for sources no longer defined", () => {
    expect(
      checkDocsTree({ counts: ok, sourceNames: names, floors: { gone: 100 }, overviews: {}, apiSources: [] }),
    ).toEqual([]);
  });

  it("flags an API source without api/overview.md", () => {
    expect(
      checkDocsTree({
        counts: ok,
        sourceNames: names,
        floors: {},
        overviews: { "c-api": false },
        apiSources: ["c-api"],
      }),
    ).toEqual(["c-api: no api/overview.md"]);
  });

  it("tolerates a listed source being missing, but still checks it when present", () => {
    const { a: _a, ...counts } = ok;
    const base = { sourceNames: names, floors: { a: 100 }, overviews: {}, apiSources: [], tolerated: { a: "blocked" } };
    expect(checkDocsTree({ ...base, counts })).toEqual([]);
    expect(checkDocsTree({ ...base, counts: ok })).toEqual(["a: 10 files, floor is 100"]);
  });
});

describe("findDocsProblems", () => {
  const base = { floors: {}, overviews: {}, apiSources: [] };

  it("names the kind of each fault", () => {
    const problems = findDocsProblems({
      counts: { b: 0, c: 2, "d-api": 5 },
      sourceNames: ["a", "b", "c", "d-api"],
      floors: { c: 10 },
      overviews: { "d-api": false },
      apiSources: ["d-api"],
    });
    expect(problems).toEqual([
      { source: "a", kind: "missing", detail: "missing (no docs/a directory)" },
      { source: "b", kind: "missing", detail: "0 files" },
      { source: "c", kind: "short", detail: "2 files, floor is 10" },
      { source: "d-api", kind: "incomplete", detail: "no api/overview.md" },
    ]);
  });

  it("leaves a tolerated missing source out", () => {
    expect(findDocsProblems({ ...base, counts: {}, sourceNames: ["a"], tolerated: { a: "blocked" } })).toEqual([]);
  });
});

describe("decideGate", () => {
  const missing = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ source: `s${i}`, kind: "missing" as const, detail: "0 files" }));

  it("publishes up to the limit and stops above it", () => {
    expect(MAX_BAD_SOURCES).toBe(10);
    expect(decideGate([], MAX_BAD_SOURCES)).toEqual({ publish: true, bad: [] });
    expect(decideGate(missing(10), MAX_BAD_SOURCES).publish).toBe(true);
    expect(decideGate(missing(11), MAX_BAD_SOURCES).publish).toBe(false);
    expect(decideGate(missing(1), 0).publish).toBe(false);
    expect(decideGate([], 0).publish).toBe(true);
  });

  it("counts a source with two faults once", () => {
    const problems = [
      { source: "a", kind: "short" as const, detail: "1 files, floor is 5" },
      { source: "a", kind: "incomplete" as const, detail: "no api/overview.md" },
    ];
    expect(decideGate(problems, 1)).toEqual({ publish: true, bad: ["a"] });
  });
});

describe("parseMaxBad", () => {
  it("defaults only when unset", () => {
    expect(parseMaxBad(undefined)).toBe(MAX_BAD_SOURCES);
    expect(parseMaxBad("0")).toBe(0);
    expect(parseMaxBad("3")).toBe(3);
  });

  it("refuses a value that is not a whole number", () => {
    for (const bad of ["", " ", "ten", "-1", "1.5", "3x"]) {
      expect(() => parseMaxBad(bad), bad).toThrow(/DOCS_GATE_MAX_BAD/);
    }
  });
});

describe("removeEmptySources", () => {
  it("removes only source directories without a file", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "docs-gate-"));
    try {
      fs.mkdirSync(path.join(dir, "empty", "nested"), { recursive: true });
      fs.writeFileSync(path.join(dir, "empty", ".stamp.json"), "{}");
      fs.mkdirSync(path.join(dir, "short", "sub"), { recursive: true });
      fs.writeFileSync(path.join(dir, "short", "sub", "a.md"), "x");
      fs.mkdirSync(path.join(dir, "_work"));
      fs.writeFileSync(path.join(dir, "_index.tsv"), "");

      expect(removeEmptySources(dir, countDocsTree(dir))).toEqual(["empty"]);
      expect(fs.readdirSync(dir).sort()).toEqual(["_index.tsv", "_work", "short"]);
      expect(fs.existsSync(path.join(dir, "short", "sub", "a.md"))).toBe(true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
