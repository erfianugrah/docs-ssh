/**
 * The health report the docs gate writes to docs/_source_health.json: when
 * each source was last fetched and what is wrong with it. It ships in the
 * image, where the smoke test and source-age.ts read it.
 */
import { isCompleteCapture } from "../shared/pinned.js";
import { type DocsTreeInput, type ProblemKind, findDocsProblems } from "./docs-gate.js";

export const HEALTH_FILE = "_source_health.json";

const BASE_MAX_AGE_DAYS = 14;

export interface SourceHealth {
  /** From the source's .stamp.json; only a real fetch rewrites it. */
  fetchedAt: string | null;
  files: number;
  /** null for a complete set of pinned captures, which cannot go stale. */
  maxAgeDays: number | null;
  state: "ok" | ProblemKind;
  problem?: string;
  /** Reason from TOLERATED_MISSING. */
  tolerated?: string;
}

export interface HealthReport {
  generatedAt: string;
  sources: Record<string, SourceHealth>;
}

export function maxAgeDays(minRefetchSeconds: number | undefined): number {
  return BASE_MAX_AGE_DAYS + Math.ceil((minRefetchSeconds ?? 0) / 86_400);
}

export function parseFetchedAt(stampText: string | null): string | null {
  try {
    const at = (JSON.parse(stampText ?? "") as { fetchedAt?: unknown } | null)?.fetchedAt;
    return typeof at === "string" && !Number.isNaN(Date.parse(at)) ? at : null;
  } catch {
    return null;
  }
}

export function buildHealth(input: {
  now: Date;
  sources: readonly { name: string; minRefetchSeconds?: number; urls?: readonly string[] }[];
  tree: DocsTreeInput;
  /** Raw .stamp.json text per source; absent or null when there is none. */
  stamps: Readonly<Record<string, string | null>>;
}): HealthReport {
  // Tolerance hides nothing here: the report states what is in the tree.
  const problems = findDocsProblems({ ...input.tree, tolerated: {} });
  const sources: Record<string, SourceHealth> = {};
  for (const source of [...input.sources].sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const own = problems.filter((p) => p.source === source.name);
    const tolerated = input.tree.tolerated?.[source.name];
    const files = input.tree.counts[source.name] ?? 0;
    sources[source.name] = {
      fetchedAt: parseFetchedAt(input.stamps[source.name] ?? null),
      files,
      maxAgeDays: isCompleteCapture(source, files) ? null : maxAgeDays(source.minRefetchSeconds),
      state: own[0]?.kind ?? "ok",
      ...(own.length > 0 && { problem: own.map((p) => p.detail).join("; ") }),
      ...(tolerated !== undefined && { tolerated }),
    };
  }
  return { generatedAt: input.now.toISOString(), sources };
}
