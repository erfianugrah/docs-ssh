/**
 * CLI for .forgejo/workflows/source-age.yml: reads the live health report and
 * exits 1 with one line per finding.
 *
 *   DOCS_HTTP_URL=https://docs.erfi.io node --import tsx/esm src/ci/source-age-cli.ts
 */
import { retryWithBackoff } from "../shared/retry.js";
import { checkSourceHealth, formatFinding } from "./source-age.js";
import { HEALTH_FILE } from "./source-health.js";

const base = process.env.DOCS_HTTP_URL || "https://docs.erfi.io";
const url = `${base.replace(/\/+$/, "")}/${HEALTH_FILE}`;

let health: unknown;
try {
  health = await retryWithBackoff(
    async () => {
      const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as unknown;
    },
    { base: 5_000 },
  );
} catch (err) {
  console.error(`source age: cannot read ${url}: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}

const findings = checkSourceHealth(health, new Date());
for (const f of findings) console.log(formatFinding(f));
console.log(`source age: ${findings.length === 0 ? "ok" : `${findings.length} finding(s)`} - ${url}`);
process.exitCode = findings.length === 0 ? 0 : 1;
