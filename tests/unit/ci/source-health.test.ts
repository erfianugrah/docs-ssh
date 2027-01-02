import { describe, it, expect } from "vitest";
import { buildHealth, maxAgeDays, parseFetchedAt } from "../../../src/ci/source-health.js";

const now = new Date("2027-01-02T03:00:00.000Z");
const stamp = (fetchedAt: string) => JSON.stringify({ fetchedAt, fileCount: 3 });

describe("maxAgeDays", () => {
  it("is 14, plus the refetch floor in days", () => {
    expect(maxAgeDays(undefined)).toBe(14);
    expect(maxAgeDays(30 * 86_400)).toBe(44);
    expect(maxAgeDays(3_600)).toBe(15);
  });
});

describe("parseFetchedAt", () => {
  it("reads the stamp time", () => {
    expect(parseFetchedAt(stamp("2027-01-01T02:00:00.000Z"))).toBe("2027-01-01T02:00:00.000Z");
  });

  it("is null for no stamp or an unreadable one", () => {
    for (const text of [null, "", "{", "null", "[]", "{}", '{"fetchedAt":5}', '{"fetchedAt":"yesterday"}']) {
      expect(parseFetchedAt(text), String(text)).toBeNull();
    }
  });
});

describe("buildHealth, pinned captures", () => {
  it("gives a complete set no maximum age, an incomplete one the usual", () => {
    const urls = ["a", "b"].map((p) => `https://web.archive.org/web/20240621203022id_/https://example.com/${p}`);
    const { sources } = buildHealth({
      now,
      sources: [
        { name: "whole", urls, minRefetchSeconds: 30 * 86_400 },
        { name: "part", urls },
      ],
      tree: { counts: { whole: 2, part: 1 }, sourceNames: ["whole", "part"], floors: {}, overviews: {}, apiSources: [] },
      stamps: {},
    });
    expect(sources.whole.maxAgeDays).toBeNull();
    expect(sources.part.maxAgeDays).toBe(14);
  });
});

describe("buildHealth", () => {
  const report = buildHealth({
    now,
    sources: [
      { name: "z" },
      { name: "a", minRefetchSeconds: 30 * 86_400 },
      { name: "gone" },
      { name: "blocked" },
      { name: "kept" },
      { name: "d-api" },
    ],
    tree: {
      counts: { z: 3, a: 2, "d-api": 1, kept: 4 },
      sourceNames: ["z", "a", "gone", "blocked", "kept", "d-api"],
      floors: { a: 5, "d-api": 2 },
      overviews: { "d-api": false },
      apiSources: ["d-api"],
      tolerated: { blocked: "challenge", kept: "challenge too" },
    },
    stamps: { z: stamp("2027-01-01T02:00:00.000Z"), a: "not json" },
  });

  it("holds one entry per source, sorted", () => {
    expect(report.generatedAt).toBe(now.toISOString());
    expect(Object.keys(report.sources)).toEqual(["a", "blocked", "d-api", "gone", "kept", "z"]);
  });

  it("records a good source", () => {
    expect(report.sources.z).toEqual({
      fetchedAt: "2027-01-01T02:00:00.000Z",
      files: 3,
      maxAgeDays: 14,
      state: "ok",
    });
  });

  it("records short and missing sources", () => {
    expect(report.sources.a).toEqual({
      fetchedAt: null,
      files: 2,
      maxAgeDays: 44,
      state: "short",
      problem: "2 files, floor is 5",
    });
    expect(report.sources.gone).toMatchObject({
      files: 0,
      state: "missing",
      problem: "missing (no docs/gone directory)",
    });
  });

  it("keeps the first kind and both details for two faults", () => {
    expect(report.sources["d-api"]).toMatchObject({
      state: "short",
      problem: "1 files, floor is 2; no api/overview.md",
    });
  });

  it("marks tolerated sources, missing or not", () => {
    expect(report.sources.blocked).toMatchObject({ state: "missing", tolerated: "challenge" });
    expect(report.sources.kept).toMatchObject({ state: "ok", tolerated: "challenge too" });
  });
});
