/** build-sources-json.sh, run with sh on a temporary tree. Needs sh + jq. */
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterAll, beforeAll, describe, it, expect } from "vitest";

const SCRIPT = path.resolve(import.meta.dirname, "../../../build-sources-json.sh");

let dir: string;
const run = () => execFileSync("sh", [SCRIPT, dir], { encoding: "utf-8" });
// Sizes depend on the filesystem: compare them with du's own figure.
const size = (name: string) =>
  execFileSync("du", ["-sh", path.join(dir, name)], { encoding: "utf-8" }).split("\t")[0];

beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "sources-json-"));
  for (const name of ["alpha", "beta", "gamma-api"]) {
    fs.mkdirSync(path.join(dir, name));
    fs.writeFileSync(path.join(dir, name, "a.md"), "x");
  }
  fs.writeFileSync(path.join(dir, "_index.tsv"), "");
});

afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

describe("build-sources-json.sh", () => {
  it("lists names, counts and sizes without a health file", () => {
    const row = (name: string) => `{"name":"${name}","count":1,"size":"${size(name)}"}`;
    expect(run()).toBe(`{"docs":[${row("alpha")}\n,${row("beta")}\n],"api":[${row("gamma-api")}\n]}`);
  });

  it("adds fetchedAt and problem from the health file", () => {
    const at = "2027-01-01T02:00:00.000Z";
    fs.writeFileSync(
      path.join(dir, "_source_health.json"),
      JSON.stringify({
        generatedAt: at,
        sources: {
          alpha: { fetchedAt: at, files: 1, maxAgeDays: 14, state: "ok" },
          beta: { fetchedAt: null, files: 1, maxAgeDays: 14, state: "short", problem: "1 files, floor is 5" },
        },
      }),
    );
    expect(JSON.parse(run())).toEqual({
      docs: [
        { name: "alpha", count: 1, size: size("alpha"), fetchedAt: at },
        { name: "beta", count: 1, size: size("beta"), problem: "1 files, floor is 5" },
      ],
      api: [{ name: "gamma-api", count: 1, size: size("gamma-api") }],
    });
  });
});
