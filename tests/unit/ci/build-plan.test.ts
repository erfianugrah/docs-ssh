import { describe, it, expect } from "vitest";
import { WARM_MAX_AGE, parseLastFetch, planBuild } from "../../../src/ci/build-plan.js";

const now = new Date("2026-10-01T02:00:00Z");
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000).toISOString();
const last = (h: number) => ({ fetchedAt: hoursAgo(h), commit: "abc1234def" });

describe("planBuild", () => {
  it("empty cache: fetch on every event", () => {
    for (const event of ["tag", "schedule", "dispatch"] as const) {
      const p = planBuild({ event, forceRefresh: false, last: null, fetcherChanged: null, now });
      expect(p).toMatchObject({ build: true, fetch: true, docsMaxAge: WARM_MAX_AGE });
    }
  });

  it("schedule after a release fetched 16h ago: skip the whole run", () => {
    const p = planBuild({ event: "schedule", forceRefresh: false, last: last(16), fetcherChanged: false, now });
    expect(p).toMatchObject({ build: false, fetch: false });
    expect(p.reason).toContain("16.0h");
  });

  it("schedule with day-old docs: warm fetch", () => {
    const p = planBuild({ event: "schedule", forceRefresh: false, last: last(23.5), fetcherChanged: false, now });
    expect(p).toMatchObject({ build: true, fetch: true, docsMaxAge: WARM_MAX_AGE });
  });

  it("code-only release on fresh docs: build without fetching", () => {
    const p = planBuild({ event: "tag", forceRefresh: false, last: last(3), fetcherChanged: false, now });
    expect(p).toMatchObject({ build: true, fetch: false });
  });

  // Runs 23927 to 27255: azure-aks stood at 348 of 520 files in the cache, and
  // a repeated run built on it and failed the gate again (docs-ssh#74).
  it("fresh docs that fail the gate: warm fetch, not a build on them", () => {
    const problems = ["azure-aks: 348 files, floor is 520", "flyio: 0 files"];
    for (const event of ["tag", "schedule", "dispatch"] as const) {
      const p = planBuild({ event, forceRefresh: false, last: last(3), fetcherChanged: false, problems, now });
      expect(p).toMatchObject({ build: true, fetch: true, docsMaxAge: WARM_MAX_AGE });
      expect(p.reason).toContain("2: azure-aks: 348 files");
    }
  });

  it("release that changed fetcher code: warm fetch even when fresh", () => {
    const p = planBuild({ event: "tag", forceRefresh: false, last: last(1), fetcherChanged: true, now });
    expect(p).toMatchObject({ build: true, fetch: true, docsMaxAge: WARM_MAX_AGE });
    expect(p.reason).toContain("fetcher code changed since abc1234");
  });

  it("schedule and dispatch also fetch after fetcher changes on fresh docs", () => {
    for (const event of ["schedule", "dispatch"] as const) {
      const p = planBuild({ event, forceRefresh: false, last: last(2), fetcherChanged: true, now });
      expect(p).toMatchObject({ build: true, fetch: true, docsMaxAge: WARM_MAX_AGE });
    }
  });

  it("unknown diff (commit not in history) counts as changed", () => {
    for (const event of ["tag", "schedule", "dispatch"] as const) {
      const p = planBuild({ event, forceRefresh: false, last: last(1), fetcherChanged: null, now });
      expect(p).toMatchObject({ build: true, fetch: true, docsMaxAge: WARM_MAX_AGE });
      expect(p.reason).toContain("cannot diff");
    }
  });

  it("manual refresh forces a full refetch", () => {
    const p = planBuild({ event: "dispatch", forceRefresh: true, last: last(1), fetcherChanged: false, now });
    expect(p).toMatchObject({ build: true, fetch: true, docsMaxAge: 0 });
  });

  it("unreadable fetchedAt: fetch", () => {
    const p = planBuild({
      event: "schedule",
      forceRefresh: false,
      last: { fetchedAt: "garbage", commit: "x" },
      fetcherChanged: false,
      now,
    });
    expect(p.fetch).toBe(true);
  });
});

describe("parseLastFetch", () => {
  it("parses a valid record", () => {
    expect(parseLastFetch('{"fetchedAt":"2026-09-30T02:00:00Z","commit":"abc","reason":"x"}')).toEqual({
      fetchedAt: "2026-09-30T02:00:00Z",
      commit: "abc",
    });
  });
  it("returns null for empty, malformed or incomplete input", () => {
    expect(parseLastFetch("")).toBeNull();
    expect(parseLastFetch("{nope")).toBeNull();
    expect(parseLastFetch('{"fetchedAt":"x"}')).toBeNull();
  });
});
