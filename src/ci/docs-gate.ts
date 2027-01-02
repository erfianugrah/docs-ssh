/**
 * Pre-build gate over a fetched docs tree. Run 28 (2026-10-05) deployed an
 * image without flyio, flyio-api, whisparr-api, akamai, azure-key-vault and
 * ietf-rfc, and with 397 of ~3600 cloudflare-blog posts; the post-deploy
 * smoke only caught it after the old image was gone. This runs on the
 * fetched tree before `docker build`.
 *
 * Up to MAX_BAD_SOURCES missing, short or incomplete sources are published
 * as they are and reported; more than that stops the build. A source that
 * fails to fetch on a warm cache keeps its previous files, so a fault here
 * means a cold start, a new source, or a fetch that wrote a degraded result.
 */
import * as fs from "node:fs";
import * as path from "node:path";

/** Above this many bad sources the fault is taken to be ours, not upstream's. */
export const MAX_BAD_SOURCES = 10;

export interface DocsTreeInput {
  /** File count per source directory present in the tree. */
  counts: Record<string, number>;
  /** Every source the image should contain (SOURCES names). */
  sourceNames: readonly string[];
  floors: Readonly<Record<string, number>>;
  /** Whether <source>/api/overview.md exists, keyed by API source. */
  overviews: Record<string, boolean>;
  apiSources: readonly string[];
  /** Sources allowed to be missing or empty (upstream blocks the fetch). */
  tolerated?: Readonly<Record<string, string>>;
}

export type ProblemKind = "missing" | "short" | "incomplete";

export interface DocsProblem {
  source: string;
  kind: ProblemKind;
  detail: string;
}

/** One entry per fault, so a source can appear twice; [] = none. */
export function findDocsProblems(input: DocsTreeInput): DocsProblem[] {
  const problems: DocsProblem[] = [];
  const add = (source: string, kind: ProblemKind, detail: string) => problems.push({ source, kind, detail });
  for (const name of input.sourceNames) {
    const count = input.counts[name];
    if (input.tolerated?.[name] && !count) continue;
    if (count === undefined) {
      add(name, "missing", `missing (no docs/${name} directory)`);
      continue;
    }
    if (count === 0) {
      add(name, "missing", "0 files");
      continue;
    }
    const floor = input.floors[name];
    if (floor !== undefined && count < floor) {
      add(name, "short", `${count} files, floor is ${floor}`);
    }
  }
  for (const name of input.apiSources) {
    if (input.sourceNames.includes(name) && input.counts[name] && input.overviews[name] === false) {
      add(name, "incomplete", "no api/overview.md");
    }
  }
  return problems;
}

export function formatProblem(p: DocsProblem): string {
  return `${p.source}: ${p.detail}`;
}

/** Returns one human-readable problem per fault; [] = pass. */
export function checkDocsTree(input: DocsTreeInput): string[] {
  return findDocsProblems(input).map(formatProblem);
}

/** Publish when at most `limit` distinct sources are bad. */
export function decideGate(problems: readonly DocsProblem[], limit: number): { publish: boolean; bad: string[] } {
  const bad = [...new Set(problems.map((p) => p.source))];
  return { publish: bad.length <= limit, bad };
}

/** DOCS_GATE_MAX_BAD; only an unset variable means the default. */
export function parseMaxBad(value: string | undefined): number {
  if (value === undefined) return MAX_BAD_SOURCES;
  if (!/^\d+$/.test(value)) throw new Error(`DOCS_GATE_MAX_BAD must be a whole number, got '${value}'`);
  return Number(value);
}

/** Counts non-dot files under each top-level directory of docsDir. */
export function countDocsTree(docsDir: string): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const entry of fs.readdirSync(docsDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith(".") || entry.name.startsWith("_")) continue;
    counts[entry.name] = countFiles(path.join(docsDir, entry.name));
  }
  return counts;
}

/** Deletes the source directories countDocsTree found no file in; returns their names. */
export function removeEmptySources(docsDir: string, counts: Readonly<Record<string, number>>): string[] {
  const empty = Object.keys(counts)
    .filter((name) => counts[name] === 0)
    .sort();
  for (const name of empty) fs.rmSync(path.join(docsDir, name), { recursive: true, force: true });
  return empty;
}

function countFiles(dir: string): number {
  let n = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) n += countFiles(p);
    else if (entry.isFile()) n++;
  }
  return n;
}
