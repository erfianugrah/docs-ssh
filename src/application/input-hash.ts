/**
 * "<entry>.<code>" hash of what produces a source's output: its DocSource
 * entry, and the code and installed packages it runs through. The nightly
 * fetch refetches a cached source whose hash moved. Code that decides output
 * has to be reachable from codeRoots().
 */
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import { isBuiltin } from "node:module";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import type { DocSource, DocSourceType } from "../domain/DocSource.js";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const INGESTORS: Record<DocSourceType, string> = {
  git: "src/ingestors/GitIngestor.ts",
  http: "src/ingestors/HttpIngestor.ts",
  rsync: "src/ingestors/RsyncIngestor.ts",
};

/** Fields that cannot change the output. */
const ENTRY_SKIP = new Set([
  "description",
  "tags",
  "pageConcurrency",
  "deadlineMs",
  "requestTimeoutMs",
  "minRefetchSeconds",
  // only the source check reads it
  "expectRedirects",
]);

/** Where the closure of a source's code starts, relative to rootDir. */
export function codeRoots(rootDir: string, source: DocSource): string[] {
  const roots = [INGESTORS[source.type], "src/normaliser/pipeline.ts", "src/application/origins.ts"];
  if (source.publicUrl) roots.push("src/application/public-urls.ts");
  if (source.type === "git") {
    // The converters spawn these, so no import points at them.
    for (const name of fs.readdirSync(path.join(rootDir, "src/ingestors"))) {
      if (name.endsWith(".py")) roots.push(`src/ingestors/${name}`);
    }
  }
  return roots;
}

/** Module specifiers a file loads at run time; type-only imports are left out. */
function runtimeImports(file: string, text: string): string[] {
  const found: string[] = [];
  const add = (node: ts.Node | undefined) => {
    if (!node || !ts.isStringLiteralLike(node)) {
      throw new Error(`input hash: ${file} imports something that is not a string literal`);
    }
    found.push(node.text);
  };
  const typeOnly = (named: ts.NamedImportBindings | ts.NamedExportBindings | undefined) =>
    !!named &&
    (ts.isNamedImports(named) || ts.isNamedExports(named)) &&
    named.elements.length > 0 &&
    named.elements.every((e) => e.isTypeOnly);
  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node)) {
      const clause = node.importClause;
      if (!clause?.isTypeOnly && !(clause && !clause.name && typeOnly(clause.namedBindings))) add(node.moduleSpecifier);
    } else if (ts.isExportDeclaration(node)) {
      if (node.moduleSpecifier && !node.isTypeOnly && !typeOnly(node.exportClause)) add(node.moduleSpecifier);
    } else if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === "require"))
    ) {
      add(node.arguments[0]);
    }
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile(file, text, ts.ScriptTarget.Latest));
  return found;
}

function resolveRelative(rootDir: string, from: string, specifier: string): string {
  const target = path.posix.join(path.posix.dirname(from), specifier);
  // Sources are .ts and imported as .js.
  for (const candidate of [target.replace(/\.js$/, ".ts"), target]) {
    if (fs.statSync(path.join(rootDir, candidate), { throwIfNoEntry: false })?.isFile()) return candidate;
  }
  throw new Error(`input hash: cannot resolve ${specifier} from ${from}`);
}

function packageVersion(rootDir: string, specifier: string, from: string): string {
  const parts = specifier.split("/");
  const name = specifier.startsWith("@") ? `${parts[0]}/${parts[1]}` : parts[0];
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, "node_modules", name, "package.json"), "utf-8"));
    return `${name}@${pkg.version}`;
  } catch {
    throw new Error(`input hash: cannot resolve ${specifier} from ${from}`);
  }
}

/** Everything the roots load, following relative imports; throws on any it cannot resolve. */
export function importClosure(rootDir: string, roots: readonly string[]): { files: string[]; packages: string[] } {
  const files = new Set<string>();
  const packages = new Set<string>();
  const queue = [...roots];
  for (let file = queue.pop(); file !== undefined; file = queue.pop()) {
    if (files.has(file)) continue;
    files.add(file);
    if (!/\.[cm]?[jt]s$/.test(file)) continue;
    for (const specifier of runtimeImports(file, fs.readFileSync(path.join(rootDir, file), "utf-8"))) {
      if (specifier.startsWith(".")) queue.push(resolveRelative(rootDir, file, specifier));
      else if (!isBuiltin(specifier)) packages.add(packageVersion(rootDir, specifier, file));
    }
  }
  return { files: [...files].sort(), packages: [...packages].sort() };
}

const digest = (text: string) => createHash("sha1").update(text).digest("hex").slice(0, 16);

function entryHash(source: DocSource): string {
  const picked = Object.entries(source)
    .filter(([k, v]) => !ENTRY_SKIP.has(k) && v !== undefined)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => [k, typeof v === "function" ? v.toString() : v]);
  return digest(JSON.stringify(picked));
}

/** One hasher per run: each closure is read once. */
export function createInputHasher(rootDir: string = REPO_ROOT): (source: DocSource) => string {
  const codeHashes = new Map<string, string>();
  const codeHash = (roots: string[]) => {
    const key = roots.join();
    let hash = codeHashes.get(key);
    if (hash === undefined) {
      const { files, packages } = importClosure(rootDir, roots);
      const contents = files.map((f) => [f, fs.readFileSync(path.join(rootDir, f), "utf-8")]);
      hash = digest(JSON.stringify([contents, packages]));
      codeHashes.set(key, hash);
    }
    return hash;
  };
  return (source) => `${entryHash(source)}.${codeHash(codeRoots(rootDir, source))}`;
}
