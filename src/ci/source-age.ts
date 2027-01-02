/**
 * What the daily check (.forgejo/workflows/source-age.yml) makes of the live
 * health report. Anything it cannot read is a finding, never a pass.
 */
import { HEALTH_FILE } from "./source-health.js";

const MAX_REPORT_AGE_DAYS = 3;
const STATES = ["ok", "missing", "short", "incomplete"];

export interface Finding {
  name: string;
  /** Days since the last fetch (for the report itself: since it was written). */
  ageDays: number | null;
  files: number | null;
  problem: string;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Findings, unknown age first, then oldest first. */
export function checkSourceHealth(health: unknown, now: Date): Finding[] {
  const findings: Finding[] = [];
  const report = (name: string, problem: string, ageDays: number | null = null, files: number | null = null) =>
    findings.push({ name, ageDays, files, problem });
  const daysSince = (at: unknown): number | null => {
    const t = typeof at === "string" ? Date.parse(at) : Number.NaN;
    return Number.isNaN(t) ? null : (now.getTime() - t) / 86_400_000;
  };

  const { generatedAt, sources } = isObject(health) ? health : ({} as Record<string, unknown>);
  const reportAge = daysSince(generatedAt);
  if (reportAge === null) report(HEALTH_FILE, "generatedAt is missing or unreadable");
  else if (reportAge > MAX_REPORT_AGE_DAYS) {
    report(HEALTH_FILE, `written more than ${MAX_REPORT_AGE_DAYS} days ago`, reportAge);
  }
  if (!isObject(sources) || Object.keys(sources).length === 0) report(HEALTH_FILE, "lists no sources");

  for (const [name, entry] of Object.entries(isObject(sources) ? sources : {})) {
    if (!isObject(entry)) {
      report(name, "malformed entry");
      continue;
    }
    const { fetchedAt, files, maxAgeDays, state, problem, tolerated } = entry;
    const age = daysSince(fetchedAt);
    if (
      typeof files !== "number" ||
      (maxAgeDays !== null && typeof maxAgeDays !== "number") ||
      typeof state !== "string" ||
      !STATES.includes(state) ||
      (fetchedAt !== null && age === null)
    ) {
      report(name, "malformed entry");
      continue;
    }
    if (tolerated) continue;
    const faults: string[] = [];
    if (state !== "ok") faults.push(typeof problem === "string" ? problem : state);
    if (age === null && files > 0) faults.push("no fetch time recorded");
    if (age !== null && maxAgeDays !== null && age > maxAgeDays) faults.push(`not fetched for more than ${maxAgeDays} days`);
    if (faults.length > 0) report(name, faults.join("; "), age, files);
  }

  const rank = (f: Finding) => f.ageDays ?? Number.MAX_VALUE;
  return findings.sort((a, b) => rank(b) - rank(a) || a.name.localeCompare(b.name));
}

export function formatFinding(f: Finding): string {
  const age = f.ageDays === null ? "age unknown" : `age ${f.ageDays.toFixed(1)} days`;
  const files = f.files === null ? "files unknown" : `${f.files} files`;
  return `${f.name} (${age}, ${files}): ${f.problem}`;
}
