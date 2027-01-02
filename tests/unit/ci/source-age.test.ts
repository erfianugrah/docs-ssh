import { describe, it, expect } from "vitest";
import { checkSourceHealth, formatFinding } from "../../../src/ci/source-age.js";

const now = new Date("2027-02-01T05:30:00.000Z");
const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000).toISOString();
const entry = (over: Record<string, unknown> = {}) => ({
  fetchedAt: daysAgo(1),
  files: 10,
  maxAgeDays: 14,
  state: "ok",
  ...over,
});
const health = (sources: Record<string, unknown>, generatedAt: unknown = daysAgo(0.1)) => ({ generatedAt, sources });
const names = (h: unknown) => checkSourceHealth(h, now).map((f) => f.name);

describe("checkSourceHealth", () => {
  it("passes a fresh, complete report", () => {
    expect(checkSourceHealth(health({ a: entry(), b: entry({ fetchedAt: daysAgo(40), maxAgeDays: 44 }) }), now)).toEqual(
      [],
    );
  });

  it("flags a source older than its allowance", () => {
    const found = checkSourceHealth(health({ a: entry({ fetchedAt: daysAgo(14.5) }) }), now);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ name: "a", files: 10 });
    expect(found[0].ageDays).toBeCloseTo(14.5);
    expect(found[0].problem).toContain("14 days");
  });

  it("lets a source without a maximum age grow old, but not go bad", () => {
    const a = entry({ fetchedAt: daysAgo(400), maxAgeDays: null });
    expect(names(health({ a }))).toEqual([]);
    expect(names(health({ a: { ...a, state: "short" } }))).toEqual(["a"]);
  });

  it("allows exactly the maximum age", () => {
    expect(names(health({ a: entry({ fetchedAt: daysAgo(14) }) }))).toEqual([]);
  });

  it("flags missing, short and incomplete sources", () => {
    const found = checkSourceHealth(
      health({
        a: entry({ state: "missing", files: 0, fetchedAt: null, problem: "0 files" }),
        b: entry({ state: "short", problem: "10 files, floor is 20" }),
        c: entry({ state: "incomplete" }),
      }),
      now,
    );
    expect(found.map((f) => f.name)).toEqual(["a", "b", "c"]);
    expect(found[0].problem).toBe("0 files");
    expect(found[1].problem).toBe("10 files, floor is 20");
    expect(found[2].problem).toBe("incomplete");
  });

  it("flags a source with files and no fetch time", () => {
    const found = checkSourceHealth(health({ a: entry({ fetchedAt: null }) }), now);
    expect(found).toMatchObject([{ name: "a", ageDays: null, files: 10 }]);
  });

  it("skips tolerated sources", () => {
    const a = entry({ state: "missing", files: 0, fetchedAt: null, tolerated: "blocked" });
    const b = entry({ fetchedAt: daysAgo(90), tolerated: "blocked" });
    expect(names(health({ a, b }))).toEqual([]);
  });

  it("puts unknown ages first, then the oldest", () => {
    const h = health({
      young: entry({ state: "short", problem: "x" }),
      old: entry({ fetchedAt: daysAgo(60) }),
      never: entry({ fetchedAt: null }),
      older: entry({ fetchedAt: daysAgo(90) }),
    });
    expect(names(h)).toEqual(["never", "older", "old", "young"]);
  });

  it("flags a report more than 3 days old", () => {
    expect(names(health({ a: entry() }, daysAgo(3)))).toEqual([]);
    expect(names(health({ a: entry() }, daysAgo(3.1)))).toEqual(["_source_health.json"]);
  });

  it("never passes a report it cannot read", () => {
    for (const bad of [null, 1, "x", [], {}, health({}), health({ a: entry() }, "soon"), { generatedAt: daysAgo(0) }]) {
      expect(checkSourceHealth(bad, now).length, JSON.stringify(bad)).toBeGreaterThan(0);
    }
  });

  it("never passes a malformed entry", () => {
    const bad = [
      null,
      "ok",
      {},
      entry({ state: "fine" }),
      entry({ maxAgeDays: "14" }),
      entry({ files: undefined }),
      entry({ fetchedAt: undefined }),
      entry({ fetchedAt: "last week" }),
    ];
    for (const e of bad) {
      expect(names(health({ a: e })), JSON.stringify(e)).toEqual(["a"]);
    }
  });
});

describe("formatFinding", () => {
  it("prints name, age, files and problem on one line", () => {
    expect(formatFinding({ name: "a", ageDays: 21.34, files: 12, problem: "too old" })).toBe(
      "a (age 21.3 days, 12 files): too old",
    );
    expect(formatFinding({ name: "b", ageDays: null, files: null, problem: "gone" })).toBe(
      "b (age unknown, files unknown): gone",
    );
  });
});
