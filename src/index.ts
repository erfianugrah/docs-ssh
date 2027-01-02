import { pruneRemovedSources } from "./application/prune-sources.js";
import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import { GitIngestor } from "./ingestors/GitIngestor.js";
import { HttpIngestor } from "./ingestors/HttpIngestor.js";
import { RsyncIngestor } from "./ingestors/RsyncIngestor.js";
import { defaultNormalisers } from "./normaliser/pipeline.js";
import { UpdateDocSets, allFailed } from "./application/UpdateDocSets.js";
import { createInputHasher } from "./application/input-hash.js";
import { SOURCES } from "./application/sources.js";
import { SOURCE_TAGS, buildSourceGroupsPayload } from "./application/source-tags.js";
import { writeOriginsTsv } from "./application/origins.js";
import { writeLinksTsv } from "./application/link-graph.js";
import { restoreCaptures } from "./application/restore-captures.js";
import { SOURCE_FLOORS } from "./ci/source-floors.js";
import { getDefaultAutoSelectFamilyAttemptTimeout, setDefaultAutoSelectFamilyAttemptTimeout } from "node:net";

// The default 250 ms attempt timeout lets the IPv6 try race out before IPv4 connects.
setDefaultAutoSelectFamilyAttemptTimeout(Math.max(3000, getDefaultAutoSelectFamilyAttemptTimeout()));

const OUT_DIR = process.env.DOCS_OUT_DIR ?? path.join(process.cwd(), "docs");
const WORK_DIR = process.env.DOCS_WORK_DIR ?? path.join(os.tmpdir(), "docs-ssh-work");
const CONCURRENCY = parseInt(process.env.DOCS_CONCURRENCY ?? "6", 10) || 6;
const MAX_AGE = parseInt(process.env.DOCS_MAX_AGE ?? "86400", 10) || 0;

// DOCS_ONLY="name1,name2" restricts the fetch to the named sources.
// Useful for verifying a single source (e.g. cloudflare-blog) without
// running the full ~30-min build. Unknown names are reported and ignored.
const onlyFilter = (process.env.DOCS_ONLY ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
let sources = SOURCES;
if (onlyFilter.length > 0) {
  const known = new Set(SOURCES.map((s) => s.name));
  const unknown = onlyFilter.filter((n) => !known.has(n));
  if (unknown.length > 0) {
    console.warn(`DOCS_ONLY: ignoring unknown source(s): ${unknown.join(", ")}`);
  }
  const wanted = new Set(onlyFilter);
  sources = SOURCES.filter((s) => wanted.has(s.name));
  if (sources.length === 0) {
    console.error(`DOCS_ONLY matched no known sources: ${onlyFilter.join(", ")}`);
    process.exit(1);
  }
  console.log(`DOCS_ONLY active — fetching ${sources.length} source(s): ${sources.map((s) => s.name).join(", ")}`);
}

// DOCS_REGRESSION_EXEMPT="name1,name2" skips the file-count regression
// guard for those sources this run (accept a deliberate change, or recover
// from a baseline a broken fetch wrote).
const regressionExempt = new Set(
  (process.env.DOCS_REGRESSION_EXEMPT ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
);
if (regressionExempt.size > 0) {
  console.log(`DOCS_REGRESSION_EXEMPT: ${[...regressionExempt].join(", ")}`);
}

const update = new UpdateDocSets({
  sources,
  ingestors: [new GitIngestor(), new HttpIngestor(), new RsyncIngestor()],
  normalisers: defaultNormalisers(),
  outDir: OUT_DIR,
  workDir: WORK_DIR,
  concurrency: CONCURRENCY,
  maxAge: MAX_AGE,
  regressionExempt,
  floors: SOURCE_FLOORS,
  inputHash: createInputHasher(),
});

const results = await update.run();

// Pages a throttled archive fetch could not refresh come back from the
// project's own earlier image (docs-ssh#93); never replaces a fetched page.
await restoreCaptures({ sources, outDir: OUT_DIR, workDir: WORK_DIR, log: console.log });

const successes = results.filter((r) => r.status === "ok");
const skipped = results.filter((r) => r.status === "skipped");
const errors = results.filter((r) => r.status === "error");

if (errors.length > 0) {
  console.warn(`\n${errors.length} source(s) failed:`);
  for (const e of errors) {
    console.warn(`  ${e.source}: ${e.error}`);
  }
}

if (allFailed(results)) {
  console.error("\nAll sources failed — aborting.");
  process.exit(1);
}

const parts = [`${successes.length} updated`];
if (skipped.length > 0) parts.push(`${skipped.length} cached`);
if (errors.length > 0) parts.push(`${errors.length} failed`);
console.log(`\n${results.length} sources: ${parts.join(", ")}.`);

// Write _source_groups.json for agents.sh. Same payload the standalone
// `commands/generate-source-groups.ts` produces — both use the shared
// pure builder so they never drift.
const sourceNames = new Set(SOURCES.map((s) => s.name));

// Renamed/removed sources would otherwise linger in the persistent cache.
const pruned = await pruneRemovedSources(OUT_DIR, sourceNames);
if (pruned.length) console.log(`Pruned ${pruned.length} removed source dir(s): ${pruned.join(", ")}`);
const groupsPayload = buildSourceGroupsPayload(sourceNames);
const groupsPath = path.join(OUT_DIR, "_source_groups.json");
await fs.writeFile(groupsPath, JSON.stringify(groupsPayload, null, 2) + "\n");
console.log(`Generated ${groupsPath} (${Object.keys(groupsPayload).length} groups)`);

// Merge every source's persisted path -> origin URL map into a root-level
// index that the read/summary tools join against for their [url] header.
// Built from <source>/.stamp.json, so cached (skipped) sources are included.
const originCount = await writeOriginsTsv(
  OUT_DIR,
  sources.map((s) => s.name),
);
console.log(`Generated ${path.join(OUT_DIR, "_origins.tsv")} (${originCount} origin URLs)`);

const linkCount = await writeLinksTsv(OUT_DIR);
console.log(`Generated ${path.join(OUT_DIR, "_links.tsv")} (${linkCount} links)`);

// Validate: warn about untagged sources (parity with the standalone CLI).
const untagged = SOURCES.filter((s) => !SOURCE_TAGS[s.name]).map((s) => s.name);
if (untagged.length) {
  console.warn(`\nWARNING: ${untagged.length} untagged sources: ${untagged.join(", ")}`);
}

// Exit explicitly. Node 22 warns and exits with 13 if a top-level await
// remains unsettled when the event loop drains — we've observed this in
// CI when a stray fetch handle outlives its source (the per-source
// deadline now catches the common case, but exit insulates against
// anything else). Failed sources keep their previous copy; only the check
// above, every source failed, is an error.
process.exit(0);
