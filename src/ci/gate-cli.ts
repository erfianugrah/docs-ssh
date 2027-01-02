/**
 * CLI for the pre-build docs gate (.forgejo/workflows/build.yml).
 *
 *   DOCS_OUT_DIR=./docs [DOCS_GATE_MAX_BAD=0] node --import tsx/esm src/ci/gate-cli.ts
 *
 * Exits 1 with one line per problem when more sources are bad than the limit.
 * Otherwise it warns about each bad source, removes empty source directories
 * from the tree (so run it on a copy you may change) and writes the health
 * report.
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { SOURCES } from "../application/sources.js";
import { decideGate, findDocsProblems, formatProblem, parseMaxBad, removeEmptySources } from "./docs-gate.js";
import { TOLERATED_MISSING } from "./source-floors.js";
import { HEALTH_FILE, buildHealth } from "./source-health.js";
import { readDocsTree } from "./tree-problems.js";

const docsDir = process.env.DOCS_OUT_DIR ?? path.join(process.cwd(), "docs");
const limit = parseMaxBad(process.env.DOCS_GATE_MAX_BAD);
const tree = readDocsTree(docsDir);
const problems = findDocsProblems(tree);
const { publish, bad } = decideGate(problems, limit);
if (!publish) {
  console.error(
    `docs gate: ${problems.length} problem(s) in ${docsDir} - not building (bad sources: ${bad.length}, limit: ${limit}):`,
  );
  for (const p of problems) console.error(`  ${formatProblem(p)}`);
  process.exit(1);
}
for (const name of bad) {
  const details = problems.filter((p) => p.source === name).map((p) => p.detail);
  console.log(`::warning::${name}: ${details.join("; ")}`);
}

const stamps: Record<string, string | null> = {};
for (const { name } of SOURCES) {
  try {
    stamps[name] = fs.readFileSync(path.join(docsDir, name, ".stamp.json"), "utf-8");
  } catch {
    stamps[name] = null;
  }
}
// Stamps are read first: an empty directory can still hold one.
removeEmptySources(docsDir, tree.counts);
const health = buildHealth({ now: new Date(), sources: SOURCES, tree, stamps });
fs.writeFileSync(path.join(docsDir, HEALTH_FILE), JSON.stringify(health) + "\n");

for (const [name, why] of Object.entries(TOLERATED_MISSING)) {
  if (!tree.counts[name]) console.warn(`docs gate: tolerating missing ${name} - ${why}`);
}
const total = Object.values(tree.counts).reduce((a, b) => a + b, 0);
console.log(`docs gate: ok - ${SOURCES.length} sources, ${total} files, ${bad.length} bad (limit ${limit})`);
