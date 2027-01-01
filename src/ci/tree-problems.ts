/** The docs gate applied to a tree on disk, for the gate and the build plan. */
import * as fs from "node:fs";
import * as path from "node:path";
import { SOURCES } from "../application/sources.js";
import { checkDocsTree, countDocsTree } from "./docs-gate.js";
import { API_OVERVIEW_SOURCES, SOURCE_FLOORS, TOLERATED_MISSING } from "./source-floors.js";

export function treeProblems(docsDir: string): { counts: Record<string, number>; problems: string[] } {
  const counts = countDocsTree(docsDir);
  const overviews: Record<string, boolean> = {};
  for (const name of API_OVERVIEW_SOURCES) {
    overviews[name] = fs.existsSync(path.join(docsDir, name, "api", "overview.md"));
  }
  const problems = checkDocsTree({
    counts,
    sourceNames: SOURCES.map((s) => s.name),
    floors: SOURCE_FLOORS,
    overviews,
    apiSources: API_OVERVIEW_SOURCES,
    tolerated: TOLERATED_MISSING,
  });
  return { counts, problems };
}
