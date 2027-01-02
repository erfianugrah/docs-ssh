import { createHash } from "node:crypto";
import * as fs from "node:fs/promises";
import * as path from "node:path";

/**
 * Restore pinned archive pages that a throttled archive fetch could not
 * refresh, from the project's own earlier published image (docs-ssh#93).
 *
 * The build workflow copies /docs/privacy-laws-canada and
 * /docs/privacy-laws-europe out of that image into `<workDir>/SEED_DIRNAME`
 * and writes `.complete` there. A page is restored only when its source is
 * selected and still pins the exact archive URL, the source already has a
 * stamp with a valid `fetchedAt`, the page is absent, and the seed copy
 * matches the expected SHA-256. Nothing is overwritten and `fetchedAt`,
 * hashes and every other stamp field are kept.
 */

export const SEED_IMAGE =
  "ghcr.io/erfianugrah/docs-ssh@sha256:f141bb3f39af9e78b67dfcaeaf3edb7c9a939e9bab505eb898eb0663cee75bb1";
export const SEED_DIRNAME = "restore-seed-f141bb3f39af";
export const SEED_COMPLETE_MARKER = ".complete";

export interface CaptureTarget {
  source: string;
  /** Page path relative to the source directory. */
  relPath: string;
  /** SHA-256 (hex) of the expected markdown. */
  sha256: string;
  /** The exact pinned archive URL listed in the source's `urls`. */
  archiveUrl: string;
}

export const CAPTURE_TARGETS: readonly CaptureTarget[] = [
  {
    source: "privacy-laws-canada",
    relPath: "www.legisquebec.gouv.qc.ca/en/document/cs/P-39.1.md",
    sha256: "51a5c3551dba5c685424f8337f7701d45857b88b16b97de18b2cae755f540302",
    archiveUrl:
      "https://web.archive.org/web/20250924145036id_/https://www.legisquebec.gouv.qc.ca/en/document/cs/P-39.1",
  },
  {
    source: "privacy-laws-europe",
    relPath: "eur-lex.europa.eu/legal-content/EN/TXT/HTML/index.md",
    sha256: "f3f0a321405d838cf4b4b6803647df18a4d54c56a95b14138a5bc727f4b33f55",
    archiveUrl:
      "https://web.archive.org/web/2024id_/https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32016R0679",
  },
  {
    source: "privacy-laws-europe",
    relPath: "www.legifrance.gouv.fr/loda/id/JORFTEXT000000886460/index.md",
    sha256: "952286c9a0057f932199d6774fc563e25fdd47ac0feced87df5146573fb14fa3",
    archiveUrl:
      "https://web.archive.org/web/20210123054454id_/https://www.legifrance.gouv.fr/loda/id/JORFTEXT000000886460/",
  },
  {
    source: "privacy-laws-europe",
    relPath: "www.legislation.gov.uk/eur/2016/679/data.htm.md",
    sha256: "8ef556437d24290ebabc58d9a4468a0de41f07c2483dc4c809020c39b06f2530",
    archiveUrl: "https://web.archive.org/web/2025id_/https://www.legislation.gov.uk/eur/2016/679/data.htm",
  },
  {
    source: "privacy-laws-europe",
    relPath: "www.legislation.gov.uk/ukpga/2018/12/data.htm.md",
    sha256: "cfac4bfaa4748546f4a1ad5bd29248eb328d66a6c990beab212577e0f9f81071",
    archiveUrl: "https://web.archive.org/web/2025id_/https://www.legislation.gov.uk/ukpga/2018/12/data.htm",
  },
];

export interface RestoreOptions {
  /** Selected sources of this run; only their `name` and `urls` are read. */
  sources: ReadonlyArray<{ name: string; urls?: readonly string[] }>;
  outDir: string;
  workDir: string;
  targets?: readonly CaptureTarget[];
  log?: (message: string) => void;
}

const MAX_PAGE_BYTES = 8 * 1024 * 1024;
const WAYBACK = /^https:\/\/web\.archive\.org\/web\/\d+id_\/(https?:\/\/.+)$/;

/** The page's original URL (query string kept), or null for a non-capture. */
export function originalUrl(archiveUrl: string): string | null {
  return WAYBACK.exec(archiveUrl)?.[1] ?? null;
}

function isSafeRel(rel: string): boolean {
  if (!rel || path.isAbsolute(rel) || rel.includes("\\")) return false;
  return rel.split("/").every((s) => s !== "" && s !== "." && s !== "..");
}

function isSafeName(name: string): boolean {
  return /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name);
}

async function countMarkdown(dir: string): Promise<number> {
  let n = 0;
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    if (e.name.startsWith(".")) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) n += await countMarkdown(p);
    else if (e.isFile() && e.name.endsWith(".md")) n++;
  }
  return n;
}

async function exists(p: string): Promise<boolean> {
  try {
    await fs.lstat(p);
    return true;
  } catch {
    return false;
  }
}

/** Returns the relPaths restored, per source name. */
export async function restoreCaptures(opts: RestoreOptions): Promise<Record<string, string[]>> {
  const log = opts.log ?? (() => {});
  const targets = opts.targets ?? CAPTURE_TARGETS;
  const restored: Record<string, string[]> = {};
  const seedRoot = path.join(opts.workDir, SEED_DIRNAME);

  if (!(await exists(path.join(seedRoot, SEED_COMPLETE_MARKER)))) return restored;

  const bySource = new Map<string, CaptureTarget[]>();
  for (const t of targets) {
    const list = bySource.get(t.source) ?? [];
    list.push(t);
    bySource.set(t.source, list);
  }

  for (const [name, list] of bySource) {
    const source = opts.sources.find((s) => s.name === name);
    if (!source || !isSafeName(name)) continue;
    const sourceDir = path.join(opts.outDir, name);
    const stampPath = path.join(sourceDir, ".stamp.json");

    let stamp: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(await fs.readFile(stampPath, "utf-8"));
      if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) continue;
      stamp = parsed as Record<string, unknown>;
    } catch {
      continue;
    }
    if (typeof stamp.fetchedAt !== "string" || Number.isNaN(Date.parse(stamp.fetchedAt))) continue;

    const origins: Record<string, string> = {
      ...((stamp.origins as Record<string, string> | undefined) ?? {}),
    };
    const done: string[] = [];

    for (const t of list) {
      const origin = originalUrl(t.archiveUrl);
      if (!origin || !isSafeRel(t.relPath) || !t.relPath.endsWith(".md")) continue;
      if (!source.urls?.includes(t.archiveUrl)) {
        log(`[restore] ${name}: ${t.relPath} skipped, source no longer pins ${t.archiveUrl}`);
        continue;
      }
      const dest = path.join(sourceDir, t.relPath);
      if (await exists(dest)) continue;

      const seedFile = path.join(seedRoot, name, t.relPath);
      let data: Buffer;
      try {
        const st = await fs.lstat(seedFile);
        if (!st.isFile() || st.size > MAX_PAGE_BYTES) continue;
        data = await fs.readFile(seedFile);
      } catch {
        continue;
      }
      if (createHash("sha256").update(data).digest("hex") !== t.sha256) {
        log(`[restore] ${name}: ${t.relPath} skipped, seed hash mismatch`);
        continue;
      }

      await fs.mkdir(path.dirname(dest), { recursive: true });
      const tmp = `${dest}.restore-${process.pid}.tmp`;
      await fs.writeFile(tmp, data, { flag: "wx" });
      try {
        // link fails with EEXIST instead of replacing a page that appeared meanwhile.
        await fs.link(tmp, dest);
      } catch {
        continue;
      } finally {
        await fs.rm(tmp, { force: true });
      }
      origins[t.relPath] = origin;
      done.push(t.relPath);
      log(`[restore] ${name}: restored ${t.relPath} from ${SEED_IMAGE}`);
    }

    if (done.length === 0) continue;

    const prior = stamp.restored as { paths?: string[] } | undefined;
    const next = {
      ...stamp,
      origins,
      fileCount: await countMarkdown(sourceDir),
      restored: {
        from: SEED_IMAGE,
        paths: [...new Set([...(prior?.paths ?? []), ...done])].sort(),
      },
    };
    const tmpStamp = `${stampPath}.restore-${process.pid}.tmp`;
    await fs.writeFile(tmpStamp, JSON.stringify(next), "utf-8");
    await fs.rename(tmpStamp, stampPath);
    restored[name] = done;
  }
  return restored;
}
