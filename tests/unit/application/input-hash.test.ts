import { describe, it, expect, afterEach } from "vitest";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { createInputHasher, importClosure, codeRoots } from "../../../src/application/input-hash.js";
import { DocSource, type DocSourceConfig } from "../../../src/domain/DocSource.js";

const tmpDirs: string[] = [];
afterEach(() => {
  for (const dir of tmpDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

function write(root: string, rel: string, content: string): void {
  const p = path.join(root, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, content);
}

/** A miniature repo with the same roots as this one. */
function fixture(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "input-hash-"));
  tmpDirs.push(root);
  write(root, "package.json", JSON.stringify({ name: "repo", version: "1.0.0" }));
  write(root, "node_modules/dep-git/package.json", JSON.stringify({ version: "1.0.0" }));
  write(root, "node_modules/@scope/dep-http/package.json", JSON.stringify({ version: "2.0.0" }));
  write(
    root,
    "src/ingestors/GitIngestor.ts",
    'import * as fs from "node:fs";\nimport x from "dep-git";\nimport { a } from "./git-helper.js";\nimport { shared } from "../shared/shared.js";\n',
  );
  write(root, "src/ingestors/git-helper.ts", 'export { deep as a } from "./deep/git-deep.js";\n');
  write(root, "src/ingestors/deep/git-deep.ts", "export const deep = 1;\n");
  write(root, "src/ingestors/render.py", "print(1)\n");
  write(
    root,
    "src/ingestors/HttpIngestor.ts",
    'import type { T } from "./only-types.js";\nimport { shared } from "../shared/shared.js";\n// import gone from "./in-a-comment.js"\nexport async function f() { return import("@scope/dep-http/sub"); }\n',
  );
  write(root, "src/ingestors/only-types.ts", "export type T = string;\n");
  write(root, "src/ingestors/RsyncIngestor.ts", 'import { shared } from "../shared/shared.js";\n');
  write(root, "src/shared/shared.ts", "export const shared = 1;\n");
  write(root, "src/normaliser/pipeline.ts", 'import { n } from "./n.js";\n');
  write(root, "src/normaliser/n.ts", "export const n = 1;\n");
  write(root, "src/application/origins.ts", "export const o = 1;\n");
  write(root, "src/application/public-urls.ts", "export const p = 1;\n");
  return root;
}

const config: DocSourceConfig = { name: "s", type: "git", format: "markdown", url: "https://example.com/r.git" };
const git = new DocSource(config);
const http = new DocSource({ ...config, type: "http" });
const rsync = new DocSource({ ...config, type: "rsync" });
const published = new DocSource({ ...config, publicUrl: (p) => `https://example.com/${p}` });

const hashAll = (root: string) => {
  const hash = createInputHasher(root);
  return { git: hash(git), http: hash(http), rsync: hash(rsync), published: hash(published) };
};

/** Which of the four sources' hashes a change to the fixture moves. */
function movedBy(change: (root: string) => void): string[] {
  const root = fixture();
  const before = hashAll(root);
  change(root);
  const after = hashAll(root);
  return Object.entries(before)
    .filter(([k, v]) => after[k as keyof typeof after] !== v)
    .map(([k]) => k);
}

const edit = (rel: string) => (root: string) => fs.appendFileSync(path.join(root, rel), "// edited\n");
const version = (rel: string, v: string) => (root: string) => write(root, rel, JSON.stringify({ version: v }));

describe("code hash", () => {
  it("does not depend on where the repo is checked out", () => {
    expect(hashAll(fixture())).toEqual(hashAll(fixture()));
  });

  it("ignores a version bump of the repo itself", () => {
    expect(movedBy(version("package.json", "1.0.1"))).toEqual([]);
  });

  it("follows a change deep in one ingestor's closure", () => {
    expect(movedBy(edit("src/ingestors/deep/git-deep.ts"))).toEqual(["git", "published"]);
  });

  it("covers the python helpers for git sources only", () => {
    expect(movedBy(edit("src/ingestors/render.py"))).toEqual(["git", "published"]);
  });

  it("covers the normalisers, the pipeline and the shared code for every source", () => {
    const all = ["git", "http", "rsync", "published"];
    expect(movedBy(edit("src/normaliser/n.ts"))).toEqual(all);
    expect(movedBy(edit("src/normaliser/pipeline.ts"))).toEqual(all);
    expect(movedBy(edit("src/application/origins.ts"))).toEqual(all);
    expect(movedBy(edit("src/shared/shared.ts"))).toEqual(all);
  });

  it("covers public-urls.ts only for sources with a publicUrl", () => {
    expect(movedBy(edit("src/application/public-urls.ts"))).toEqual(["published"]);
  });

  it("follows the installed version of imported packages", () => {
    expect(movedBy(version("node_modules/dep-git/package.json", "1.1.0"))).toEqual(["git", "published"]);
    expect(movedBy(version("node_modules/@scope/dep-http/package.json", "2.1.0"))).toEqual(["http"]);
  });

  it("skips type-only imports", () => {
    expect(movedBy(edit("src/ingestors/only-types.ts"))).toEqual([]);
  });

  it.each([
    ['import "./missing.js";', "./missing.js"],
    ['export * from "../nowhere.js";', "../nowhere.js"],
    ['const m = require("not-installed");', "not-installed"],
    ['const name = "x"; await import(name);', "not a string literal"],
  ])("throws on %s", (line, message) => {
    const root = fixture();
    fs.appendFileSync(path.join(root, "src/ingestors/deep/git-deep.ts"), `${line}\n`);
    expect(() => createInputHasher(root)(git)).toThrow(message);
  });

  it("follows the real sources' code and leaves the orchestration out", () => {
    const root = process.cwd();
    const files = (s: DocSource) => importClosure(root, codeRoots(root, s)).files;
    const gitFiles = files(git);
    expect(gitFiles).toEqual(
      expect.arrayContaining([
        "src/ingestors/GitIngestor.ts",
        "src/ingestors/rst-render.py",
        "src/ingestors/jinja-render.py",
        "src/normaliser/pipeline.ts",
        "src/normaliser/HtmlNormaliser.ts",
        "src/normaliser/resolvePartials.ts",
        "src/shared/retry.ts",
      ]),
    );
    expect(gitFiles).not.toContain("src/ingestors/HttpIngestor.ts");
    expect(files(http)).toContain("src/ingestors/discovery/sitemap.ts");
    expect(files(published)).toContain("src/application/public-urls.ts");
    for (const s of [git, http, rsync, published]) {
      expect(files(s)).not.toContain("src/application/UpdateDocSets.ts");
      expect(files(s)).not.toContain("src/application/sources.ts");
    }
    const packages = importClosure(root, codeRoots(root, git)).packages.map((p) => p.slice(0, p.lastIndexOf("@")));
    expect(packages).toEqual(expect.arrayContaining(["@asciidoctor/core", "turndown", "turndown-plugin-gfm", "js-yaml"]));
  });
});

describe("entry hash", () => {
  const hash = createInputHasher(process.cwd());
  const entry = (extra: Partial<DocSourceConfig>) => hash(new DocSource({ ...config, ...extra })).split(".")[0];
  const base = entry({});

  it("changes with any field that can change the output", () => {
    for (const extra of [
      { url: "https://example.com/other.git" },
      { paths: ["docs"] },
      { userAgent: "browser" },
      { htmlContentClass: "page" },
      { publicUrl: (p: string) => p },
    ] satisfies Partial<DocSourceConfig>[]) {
      expect(entry(extra)).not.toBe(base);
    }
    expect(entry({ publicUrl: (p) => `a/${p}` })).not.toBe(entry({ publicUrl: (p) => `b/${p}` }));
  });

  it("ignores description, tags, throughput knobs and expectRedirects", () => {
    expect(
      entry({
        description: "d",
        tags: ["t"],
        pageConcurrency: 1,
        deadlineMs: 2,
        requestTimeoutMs: 3,
        minRefetchSeconds: 4,
        expectRedirects: true,
      }),
    ).toBe(base);
  });
});
