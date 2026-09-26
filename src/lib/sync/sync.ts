import { createHash, randomBytes } from "node:crypto";
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { buildSnapshot } from "@/lib/content/build";
import type { Snapshot } from "@/lib/content/types";
import { cleanSubfolder, createRunner, remoteHead, scrub, type RepoConfig, type Runner } from "@/lib/git/git";
import { readState, writeState, type CurrentSnapshot } from "@/lib/sync/state";

/** Bump when the shape of a snapshot changes, so old snapshots are rebuilt on the next sync. */
const BUILD_VERSION = "1";

export type SyncOutcome =
  | { status: "updated"; commit: string; message: string; pages: number; warnings: number }
  | { status: "unchanged"; commit: string }
  | { status: "error"; error: string };

export const snapshotsDir = (dataDir: string) => join(dataDir, "snapshots");
export const snapshotDir = (dataDir: string, id: string) => join(snapshotsDir(dataDir), id);

export const fingerprintOf = (cfg: RepoConfig) => createHash("sha256").update([cfg.url, cfg.branch, cfg.subfolder, cfg.depth, BUILD_VERSION].join("\0")).digest("hex").slice(0, 16);

/** ISO date of the newest commit that touched each file. Files that only appear in the shallow boundary have no known date. */
export async function commitDates(runner: Runner, repoDir: string, depth: number): Promise<Map<string, string>> {
  const boundary = new Set((await readFile(join(repoDir, ".git", "shallow"), "utf8").catch(() => "")).split("\n").map((line) => line.trim()).filter(Boolean));
  const out = await runner.git(["-c", "core.quotePath=false", "log", `--max-count=${depth}`, "--no-renames", "-m", "--first-parent", "--name-only", "--format=%x01%H %cI"], repoDir, 120_000);
  const dates = new Map<string, string>();
  let current: { hash: string; date: string } | null = null;
  for (const line of out.split("\n")) {
    if (line.startsWith("\u0001")) {
      const [hash, date] = line.slice(1).split(" ");
      current = hash && date ? { hash, date } : null;
      continue;
    }
    if (!line || !current || dates.has(line)) continue;
    // A boundary commit lists every file as new, which says nothing about when the file really changed.
    if (boundary.has(current.hash)) continue;
    dates.set(line, current.date);
  }
  return dates;
}

async function removeOldSnapshots(dataDir: string, keep: string[]): Promise<void> {
  const dir = snapshotsDir(dataDir);
  const names = await readdir(dir).catch(() => [] as string[]);
  await Promise.all(names.filter((name) => !keep.includes(name)).map((name) => rm(join(dir, name), { recursive: true, force: true })));
}

/** Removes half-finished work from a sync that was cut off, e.g. by a restart. Call it once at start-up. */
export async function cleanTemp(dataDir: string): Promise<void> {
  await rm(join(dataDir, "tmp"), { recursive: true, force: true });
}

/**
 * One sync. It asks the remote for the branch tip first and stops when nothing changed. Otherwise it clones into a
 * fresh temporary directory, builds the whole site from it, and only when all of that worked moves the directory into
 * place and points the state file at it. Any failure removes the temporary work and leaves the last good version
 * serving, with the error recorded.
 */
export async function syncOnce(input: { repo: RepoConfig; dataDir: string; trigger: string; force?: boolean }): Promise<SyncOutcome> {
  const { repo: cfg, dataDir } = input;
  const started = Date.now();
  const previous = readState(dataDir);
  const id = `${Date.now().toString(36)}${randomBytes(3).toString("hex")}`;
  const tmp = join(dataDir, "tmp", id);
  const fingerprint = fingerprintOf(cfg);
  let runner: Runner | null = null;
  const record = (patch: Partial<ReturnType<typeof readState>>) => writeState(dataDir, { ...readState(dataDir), lastAttemptAt: new Date(started).toISOString(), lastTrigger: input.trigger, durationMs: Date.now() - started, ...patch });

  try {
    const subfolder = cleanSubfolder(cfg.subfolder) ?? "";
    runner = await createRunner(cfg, join(dataDir, "work"));
    const head = await remoteHead(runner, cfg);
    const current = previous.snapshot;
    if (current && !input.force && current.commit === head && current.fingerprint === fingerprint && (await stat(snapshotDir(dataDir, current.id)).catch(() => null))) {
      record({ lastSuccessAt: new Date().toISOString(), lastError: null });
      return { status: "unchanged", commit: head };
    }

    await mkdir(tmp, { recursive: true });
    const repoDir = join(tmp, "repo");
    await runner.git(["clone", "--depth", String(cfg.depth), "--branch", cfg.branch, "--single-branch", "--no-tags", "--no-recurse-submodules", "--", runner.repo.url, repoDir], undefined, 300_000);
    const info = (await runner.git(["log", "-1", "--format=%H%x00%s%x00%cI"], repoDir)).trim().split("\0");
    const commit = info[0] ?? head;
    const message = (info[1] ?? "").slice(0, 300);
    const commitDate = info[2] ?? null;
    const dates = await commitDates(runner, repoDir, cfg.depth).catch(() => null);
    await rm(join(repoDir, ".git"), { recursive: true, force: true });

    const root = subfolder ? join(repoDir, subfolder) : repoDir;
    if (!(await stat(root).then((entry) => entry.isDirectory()).catch(() => false))) throw new Error(`The folder “${subfolder}” does not exist on the branch “${cfg.branch}”.`);
    const source = { url: runner.repo.kind === "file" ? cfg.url : `${runner.repo.url}`, branch: cfg.branch, subfolder };
    const snapshot: Snapshot = await buildSnapshot({ root, id, source, commit, commitMessage: message, commitDate, dates });
    if (Object.keys(snapshot.pages).length === 0) throw new Error("No Markdown files were found. Add an index.md, or check the branch and the subfolder.");
    await writeFile(join(tmp, "snapshot.json"), JSON.stringify(snapshot));

    // The swap: one rename into place, then one rename of the state file. Until the second one, nothing has changed.
    await mkdir(snapshotsDir(dataDir), { recursive: true });
    await rename(tmp, snapshotDir(dataDir, id));
    const now = new Date().toISOString();
    const next: CurrentSnapshot = { id, commit, commitMessage: message, commitDate, syncedAt: now, source, fingerprint, pages: Object.keys(snapshot.pages).length, warnings: snapshot.warnings.slice(0, 50) };
    record({ snapshot: next, lastSuccessAt: now, lastError: null, lastErrorAt: null });
    // The version before this one stays for a while, so requests that already started can finish.
    await removeOldSnapshots(dataDir, [id, ...(previous.snapshot ? [previous.snapshot.id] : [])]);
    return { status: "updated", commit, message, pages: next.pages, warnings: snapshot.warnings.length };
  } catch (error) {
    await rm(tmp, { recursive: true, force: true }).catch(() => undefined);
    const message = scrub(error instanceof Error ? error.message : String(error), [cfg.token, cfg.deployKey]);
    try { record({ lastError: message, lastErrorAt: new Date().toISOString() }); } catch { /* the data folder is not writable; the log below still says why */ }
    return { status: "error", error: message };
  } finally {
    await runner?.cleanup().catch(() => undefined);
    await rm(tmp, { recursive: true, force: true }).catch(() => undefined);
  }
}
