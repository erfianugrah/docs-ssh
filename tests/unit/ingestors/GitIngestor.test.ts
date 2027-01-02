import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { GitIngestor } from "../../../src/ingestors/GitIngestor.js";
import { DocSource } from "../../../src/domain/DocSource.js";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import * as os from "node:os";
import { execSync } from "node:child_process";

describe("GitIngestor", () => {
  const ingestor = new GitIngestor();
  // Fast-retry ingestor for tests that exercise the retry path without
  // waiting real exponential-backoff seconds.
  const fastIngestor = new GitIngestor({ retries: 2, base: 10, jitter: 0 });

  it("supports git sources", () => {
    const src = new DocSource({ name: "x", type: "git", format: "markdown", url: "https://x.com" });
    expect(ingestor.supports(src)).toBe(true);
  });

  it("does not support http sources", () => {
    const src = new DocSource({ name: "x", type: "http", format: "html", url: "https://x.com" });
    expect(ingestor.supports(src)).toBe(false);
  });

  it("returns a DocSet with correct source name", async () => {
    // Use a local bare git repo as the remote to avoid network calls
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "docs-ssh-test-"));
    const repoDir = path.join(tmpDir, "repo");
    const workDir = path.join(tmpDir, "work");
    await fs.mkdir(repoDir);
    await fs.mkdir(workDir);

    // Init a minimal git repo with one markdown file
    execSync("git init --bare --initial-branch=main", { cwd: repoDir, stdio: "pipe" });

    const cloneDir = path.join(tmpDir, "clone");
    execSync(`git clone ${repoDir} ${cloneDir}`, { stdio: "pipe" });
    execSync("git config user.email 'test@test.com'", { cwd: cloneDir, stdio: "pipe" });
    execSync("git config user.name 'Test'", { cwd: cloneDir, stdio: "pipe" });
    await fs.mkdir(path.join(cloneDir, "docs"), { recursive: true });
    await fs.writeFile(path.join(cloneDir, "docs", "index.md"), "# Hello");
    execSync("git add .", { cwd: cloneDir, stdio: "pipe" });
    execSync("git -c commit.gpgsign=false commit -m 'init'", { cwd: cloneDir, stdio: "pipe" });
    execSync("git push origin main", { cwd: cloneDir, stdio: "pipe" });

    const src = new DocSource({
      name: "test-repo",
      type: "git",
      format: "markdown",
      url: repoDir,
      paths: ["docs"],
      rootPath: "docs",
    });

    const set = await ingestor.ingest(src, workDir);

    expect(set.id).toBe("test-repo");
    expect(set.size).toBeGreaterThan(0);
    expect(set.hasFile("index.md")).toBe(true);
    expect(set.getFile("index.md")?.content).toContain("# Hello");

    await fs.rm(tmpDir, { recursive: true });
  }, 30_000);

  it("recovers from a leftover partial-clone dir on the clone path", async () => {
    // If a previous run's clone was killed partway (network drop,
    // timeout), the target dir may still exist with partial content.
    // A partial dir that looks 'present' should be cleaned before
    // clone retries so we don't hit "destination path already exists".
    //
    // Simulate: bare repo is valid and reachable, but the cloneDir
    // already contains junk from a pretend-partial previous attempt.
    // Clone should succeed by wiping the leftover.
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "docs-ssh-partial-"));
    const repoDir = path.join(tmpDir, "repo");
    const workDir = path.join(tmpDir, "work");
    await fs.mkdir(repoDir);
    await fs.mkdir(workDir);

    // Build a valid bare repo
    execSync("git init --bare --initial-branch=main", { cwd: repoDir, stdio: "pipe" });
    const seedDir = path.join(tmpDir, "seed");
    execSync(`git clone ${repoDir} ${seedDir}`, { stdio: "pipe" });
    execSync("git config user.email 'test@test.com'", { cwd: seedDir, stdio: "pipe" });
    execSync("git config user.name 'Test'", { cwd: seedDir, stdio: "pipe" });
    await fs.writeFile(path.join(seedDir, "README.md"), "# Valid");
    execSync("git add .", { cwd: seedDir, stdio: "pipe" });
    execSync("git -c commit.gpgsign=false commit -m 'init'", { cwd: seedDir, stdio: "pipe" });
    execSync("git push origin main", { cwd: seedDir, stdio: "pipe" });

    // Pre-pollute the clone target with junk that ISN'T a valid git
    // repo so the pull path would fail, AND has content that would
    // make git clone error with "destination path ... not empty".
    const cloneDir = path.join(workDir, "partial");
    await fs.mkdir(cloneDir);
    await fs.writeFile(path.join(cloneDir, "stray.txt"), "leftover");

    const src = new DocSource({
      name: "partial",
      type: "git",
      format: "markdown",
      url: repoDir,
    });

    // Current behaviour: exists(cloneDir) is true → pull branch runs.
    // pull fails (not a git repo). Source errors, no recovery.
    // After fix: detect non-repo dir and fall through to clone with
    // cleanup, or clean unconditionally on the clone path before
    // retrying. Either way, the source should succeed.
    const set = await fastIngestor.ingest(src, workDir);
    expect(set.size).toBeGreaterThan(0);
    expect(set.hasFile("README.md")).toBe(true);

    await fs.rm(tmpDir, { recursive: true });
  }, 30_000);

  it("retries transient clone failures with backoff", async () => {
    // A bogus URL - git will fail immediately on each attempt. We just
    // check that the attempt count reflects retry behaviour by measuring
    // elapsed time (2 retries * 10ms base = 30ms total, vs ~0ms without).
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "docs-ssh-retry-"));
    const workDir = path.join(tmpDir, "work");
    await fs.mkdir(workDir);

    const src = new DocSource({
      name: "bogus",
      type: "git",
      format: "markdown",
      url: "/nonexistent/path/to/repo.git",
    });

    // Fake only setTimeout/clearTimeout/Date so retryWithBackoff's backoff
    // sleeps are deterministic, but leave setImmediate real - real git
    // child_process spawns complete on the real event loop and need a
    // real macrotask yield (setImmediate) to drain between fake sleeps.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    try {
      const start = Date.now();
      let settled = false;
      const p = fastIngestor.ingest(src, workDir);
      // Attach handlers up front so an early rejection is never unhandled.
      p.then(() => { settled = true; }, () => { settled = true; });
      const assertion = expect(p).rejects.toThrow();

      // Drain real I/O (recursive fs.rm of a partial clone dir + git
      // spawns) until a fake backoff sleep is scheduled
      // (vi.getTimerCount() > 0) or the ingest settles. The recursive
      // rm can take many event-loop turns, so loop on a condition rather
      // than a fixed turn count.
      const drainUntilProgress = async () => {
        for (let i = 0; i < 5_000; i++) {
          await new Promise<void>((r) => setImmediate(r));
          if (vi.getTimerCount() > 0 || settled) return;
        }
      };

      // 3 git-clone attempts, 2 backoff sleeps (10ms + 20ms, jitter: 0).
      // Advance exactly each sleep's duration so fake Date is exact.
      await drainUntilProgress();               // attempt 0 fails -> 10ms sleep
      await vi.advanceTimersByTimeAsync(10);     // fire first backoff
      await drainUntilProgress();               // attempt 1 fails -> 20ms sleep
      await vi.advanceTimersByTimeAsync(20);     // fire second backoff
      await drainUntilProgress();               // attempt 2 fails -> throw
      await assertion;
      const elapsed = Date.now() - start;

      // With base=10ms and retries=2: delays are 10ms + 20ms = 30ms exact
      // (jitter: 0). Fake Date makes this exact - no CI-load flake.
      expect(elapsed).toBe(30);
    } finally {
      vi.useRealTimers();
    }

    await fs.rm(tmpDir, { recursive: true });
  }, 10_000);

  it("re-applies sparse-checkout when source.paths changes between runs", async () => {
    // On first ingest, sparse-checkout restricts to ["a"]. On a second
    // ingest with paths=["a","b"], the new path "b" must become visible.
    // Previously the sparse-checkout step only ran on initial clone;
    // subsequent runs kept the stored sparse config and newly requested
    // paths were silently ignored.
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "docs-ssh-sparse-"));
    const repoDir = path.join(tmpDir, "repo");
    const workDir = path.join(tmpDir, "work");
    await fs.mkdir(repoDir);
    await fs.mkdir(workDir);

    execSync("git init --bare --initial-branch=main", { cwd: repoDir, stdio: "pipe" });

    const cloneDir = path.join(tmpDir, "clone");
    execSync(`git clone ${repoDir} ${cloneDir}`, { stdio: "pipe" });
    execSync("git config user.email 'test@test.com'", { cwd: cloneDir, stdio: "pipe" });
    execSync("git config user.name 'Test'", { cwd: cloneDir, stdio: "pipe" });
    await fs.mkdir(path.join(cloneDir, "a"), { recursive: true });
    await fs.mkdir(path.join(cloneDir, "b"), { recursive: true });
    await fs.writeFile(path.join(cloneDir, "a", "index.md"), "# A");
    await fs.writeFile(path.join(cloneDir, "b", "index.md"), "# B");
    execSync("git add .", { cwd: cloneDir, stdio: "pipe" });
    execSync("git -c commit.gpgsign=false commit -m 'init'", { cwd: cloneDir, stdio: "pipe" });
    execSync("git push origin main", { cwd: cloneDir, stdio: "pipe" });

    // First ingest: only path "a"
    const src1 = new DocSource({
      name: "sparse-test",
      type: "git",
      format: "markdown",
      url: repoDir,
      paths: ["a"],
    });
    const set1 = await ingestor.ingest(src1, workDir);
    expect(set1.hasFile("a/index.md")).toBe(true);
    expect(set1.hasFile("b/index.md")).toBe(false);

    // Second ingest on the SAME workDir: now request both "a" and "b".
    // The clone already exists — sparse-checkout must be re-applied.
    const src2 = new DocSource({
      name: "sparse-test",
      type: "git",
      format: "markdown",
      url: repoDir,
      paths: ["a", "b"],
    });
    const set2 = await ingestor.ingest(src2, workDir);
    expect(set2.hasFile("a/index.md")).toBe(true);
    expect(set2.hasFile("b/index.md")).toBe(true);

    await fs.rm(tmpDir, { recursive: true });
  }, 30_000);

  it("sparse-checks out a single-FILE path on a fresh clone AND on the existing clone", async () => {
    // SVD sources list one .svd file in `paths`. Cone-mode
    // `git sparse-checkout set <file>` only passes on the first run,
    // when `clone --no-checkout` has left the index empty; on the next
    // run (clone kept in work/) the index holds the file and git
    // refuses: "'<path>' is not a directory" (build.yml runs 255, 258).
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "docs-ssh-sparse-file-"));
    const repoDir = path.join(tmpDir, "repo");
    const workDir = path.join(tmpDir, "work");
    await fs.mkdir(repoDir);
    await fs.mkdir(workDir);
    execSync("git init --bare --initial-branch=main", { cwd: repoDir, stdio: "pipe" });

    const cloneDir = path.join(tmpDir, "clone");
    execSync(`git clone ${repoDir} ${cloneDir}`, { stdio: "pipe" });
    const svdDir = path.join(cloneDir, "mdk", "dev");
    await fs.mkdir(svdDir, { recursive: true });
    const svd = (name: string) =>
      `<device><name>${name}</name><peripherals><peripheral><name>GPIO</name>` +
      `<baseAddress>0x50000000</baseAddress><registers><register><name>OUT</name>` +
      `<addressOffset>0x504</addressOffset></register></registers></peripheral></peripherals></device>`;
    await fs.writeFile(path.join(svdDir, "dev.svd"), svd("DEV"));
    await fs.writeFile(path.join(svdDir, "other.svd"), svd("OTHER"));
    execSync("git add .", { cwd: cloneDir, stdio: "pipe" });
    execSync("git -c user.name=Test -c user.email=test -c commit.gpgsign=false commit -m 'init'", {
      cwd: cloneDir,
      stdio: "pipe",
    });
    execSync("git push origin main", { cwd: cloneDir, stdio: "pipe" });

    const src = new DocSource({
      name: "svd-file-test",
      type: "git",
      format: "svd",
      url: `file://${repoDir}`,
      paths: ["mdk/dev/dev.svd"],
    });
    for (let run = 1; run <= 2; run++) {
      const set = await ingestor.ingest(src, workDir);
      expect(set.hasFile("dev/index.md"), `run ${run}`).toBe(true);
      expect(set.hasFile("dev/GPIO.md"), `run ${run}`).toBe(true);
      // Only the listed file is ingested, not its siblings.
      expect(set.hasFile("other/index.md"), `run ${run}`).toBe(false);
    }

    await fs.rm(tmpDir, { recursive: true });
  }, 30_000);

  it("stores full 40-char SHA as version (not --short)", async () => {
    // Freshness check in UpdateDocSets compares remote full-SHA against
    // stamp.gitSha. If we stored a --short SHA, it would auto-disambiguate
    // to 7-10 chars and never match the full 40-char remote SHA.
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "docs-ssh-sha-"));
    const repoDir = path.join(tmpDir, "repo");
    const workDir = path.join(tmpDir, "work");
    await fs.mkdir(repoDir);
    await fs.mkdir(workDir);

    execSync("git init --bare --initial-branch=main", { cwd: repoDir, stdio: "pipe" });

    const cloneDir = path.join(tmpDir, "clone");
    execSync(`git clone ${repoDir} ${cloneDir}`, { stdio: "pipe" });
    execSync("git config user.email 'test@test.com'", { cwd: cloneDir, stdio: "pipe" });
    execSync("git config user.name 'Test'", { cwd: cloneDir, stdio: "pipe" });
    await fs.writeFile(path.join(cloneDir, "README.md"), "# Hi");
    execSync("git add .", { cwd: cloneDir, stdio: "pipe" });
    execSync("git -c commit.gpgsign=false commit -m 'init'", { cwd: cloneDir, stdio: "pipe" });
    execSync("git push origin main", { cwd: cloneDir, stdio: "pipe" });

    const src = new DocSource({
      name: "sha-test",
      type: "git",
      format: "markdown",
      url: repoDir,
    });

    const set = await ingestor.ingest(src, workDir);

    expect(set.version).toBeDefined();
    expect(set.version).toMatch(/^[0-9a-f]{40}$/);

    await fs.rm(tmpDir, { recursive: true });
  }, 30_000);

  // ─── a kept clone whose upstream moved (docs-ssh#90) ───────────

  describe("cached clone", () => {
    const git = (cwd: string, args: string) =>
      execSync(`git -c user.name=Test -c user.email=test -c commit.gpgsign=false ${args}`, {
        cwd,
        stdio: "pipe",
      });

    let tmp: string;
    let workDir: string;

    beforeEach(async () => {
      tmp = await fs.mkdtemp(path.join(os.tmpdir(), "docs-ssh-moved-"));
      workDir = path.join(tmp, "work");
      await fs.mkdir(workDir);
    });

    afterEach(async () => {
      await fs.rm(tmp, { recursive: true, force: true });
    });

    /** Bare repo `name` with one page; returns its path and the seeding clone. */
    async function upstream(name: string, page: string) {
      const bare = path.join(tmp, `${name}.git`);
      const seed = path.join(tmp, `${name}-seed`);
      await fs.mkdir(bare);
      git(bare, "init --bare --initial-branch=main");
      git(tmp, `clone ${bare} ${seed}`);
      await fs.mkdir(path.join(seed, "docs"));
      await fs.writeFile(path.join(seed, "docs", page), "# Page");
      git(seed, "add .");
      git(seed, "commit -m init");
      git(seed, "push origin main");
      return { bare, seed };
    }

    // file:// so that --depth applies, as against a real forge.
    const source = (bare: string) =>
      new DocSource({
        name: "moved",
        type: "git",
        format: "markdown",
        url: `file://${bare}`,
        paths: ["docs"],
        rootPath: "docs",
      });

    // A file only the original clone holds: gone means it was replaced.
    const marker = () => path.join(workDir, "moved", ".git", "test-marker");

    it("clones anew when the source url changed", async () => {
      const a = await upstream("a", "old.md");
      const b = await upstream("b", "new.md");
      await fastIngestor.ingest(source(a.bare), workDir);

      const set = await fastIngestor.ingest(source(b.bare), workDir);

      expect(set.hasFile("new.md")).toBe(true);
      expect(set.hasFile("old.md")).toBe(false);
      expect(await fs.readdir(workDir)).toEqual(["moved"]);
    }, 30_000);

    it("clones anew when upstream renamed its default branch", async () => {
      const a = await upstream("a", "old.md");
      await fastIngestor.ingest(source(a.bare), workDir);
      await fs.writeFile(path.join(a.seed, "docs", "new.md"), "# New");
      git(a.seed, "add .");
      git(a.seed, "commit -m more");
      git(a.seed, "push origin main:latest");
      git(a.bare, "symbolic-ref HEAD refs/heads/latest");
      git(a.seed, "push origin --delete main");

      const set = await fastIngestor.ingest(source(a.bare), workDir);

      expect(set.hasFile("new.md")).toBe(true);
      // The next run pulls the new clone as usual.
      await fs.writeFile(marker(), "");
      await fastIngestor.ingest(source(a.bare), workDir);
      await expect(fs.access(marker())).resolves.toBeUndefined();
    }, 30_000);

    it("keeps the clone when the upstream cannot be reached", async () => {
      const a = await upstream("a", "old.md");
      await fastIngestor.ingest(source(a.bare), workDir);
      await fs.writeFile(marker(), "");
      await fs.rename(a.bare, `${a.bare}.away`);

      await expect(fastIngestor.ingest(source(a.bare), workDir)).rejects.toThrow();
      await expect(fs.access(marker())).resolves.toBeUndefined();

      await fs.rename(`${a.bare}.away`, a.bare);
      const set = await fastIngestor.ingest(source(a.bare), workDir);
      expect(set.hasFile("old.md")).toBe(true);
      await expect(fs.access(marker())).resolves.toBeUndefined();
    }, 30_000);

    it("keeps the old clone usable when the new clone fails", async () => {
      const a = await upstream("a", "old.md");
      await fastIngestor.ingest(source(a.bare), workDir);
      await fs.writeFile(marker(), "");

      const gone = source(path.join(tmp, "nowhere.git"));
      await expect(fastIngestor.ingest(gone, workDir)).rejects.toThrow();

      await expect(fs.access(marker())).resolves.toBeUndefined();
      expect(await fs.readdir(workDir)).toEqual(["moved"]);
      const set = await fastIngestor.ingest(source(a.bare), workDir);
      expect(set.hasFile("old.md")).toBe(true);
    }, 30_000);
  });
});
