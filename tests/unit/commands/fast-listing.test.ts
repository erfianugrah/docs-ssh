/**
 * The sources, agents and setup builtins, run with sh on a temporary tree:
 * same output with the build-time _sources.json as by walking the tree.
 * Needs sh + jq + rg.
 */
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterAll, beforeAll, describe, it, expect } from "vitest";

const REPO = path.resolve(import.meta.dirname, "../../..");

let dir: string;
let sourcesJson: string;

const write = (rel: string, body = "x") => {
  fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
  fs.writeFileSync(path.join(dir, rel), body);
};
const run = (cmd: string) =>
  execFileSync("sh", [path.join(REPO, "commands", `${cmd}.sh`)], {
    encoding: "utf-8",
    env: { ...process.env, DOCS_ROOT: dir, FORCE_COLOR: "0", SSH_ORIGINAL_COMMAND: cmd },
  });
const prepared = () => path.join(dir, "_sources.json");
const total = (out: string) => out.trimEnd().split("\n").at(-1);

beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "fast-listing-"));
  // "alpha-api" sorts before "alpha" in some shells' "*/" globs.
  write("alpha/a.md");
  write("alpha/deep/b.md", "y".repeat(100_000));
  write("alpha/deep/raw.html");
  write("alpha-api/api/overview.md");
  write("beta/a.md");
  fs.mkdirSync(path.join(dir, "empty"));
  write("_index.tsv", "alpha/a.md\tA\tsummary\n");
  sourcesJson = execFileSync("sh", [path.join(REPO, "build-sources-json.sh"), dir], { encoding: "utf-8" });
});

afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

describe.each(["sources", "agents", "setup"])("%s builtin", (cmd) => {
  it("prints the same with and without _sources.json", () => {
    // The file itself is one of the files beside the source directories.
    write("_sources.json", "");
    const walked = run(cmd);
    write("_sources.json", sourcesJson);
    expect(run(cmd)).toBe(walked);
    fs.rmSync(prepared());
  });
});

describe("_sources.json use", () => {
  // Counts no walk would find, to show where the numbers come from.
  const doctored = (edit: (entry: { name: string; count: number; size?: string }) => void) => {
    const json = JSON.parse(sourcesJson);
    [...json.docs, ...json.api].forEach(edit);
    write("_sources.json", JSON.stringify(json));
  };

  it("takes counts and sizes from the file", () => {
    doctored((e) => Object.assign(e, { count: 1000, size: "9.9G" }));
    const out = run("sources");
    expect(out).toMatch(/beta\s+1000 files\s+9\.9G/);
    // 4 sources x 1000, plus _index.tsv and _sources.json.
    expect(total(out)).toBe("Total: 4002 files");
    expect(run("setup")).toContain("with 4000 searchable docs");
    expect(run("agents")).toContain("serves 4000+ documentation pages");
  });

  it("walks for sources when the file has no sizes", () => {
    doctored((e) => {
      e.count = 1000;
      delete e.size;
    });
    expect(run("sources")).toMatch(/beta\s+1 files/);
    expect(run("setup")).toContain("with 4000 searchable docs");
  });

  it("walks when a directory is not in the file", () => {
    doctored((e) => (e.count = 1000));
    write("gamma/a.md");
    expect(run("sources")).toMatch(/beta\s+1 files/);
    expect(run("setup")).toContain("with 6 searchable docs");
    fs.rmSync(path.join(dir, "gamma"), { recursive: true });
  });
});
