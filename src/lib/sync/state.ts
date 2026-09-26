import { mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import type { Source } from "@/lib/content/types";

export interface CurrentSnapshot {
  id: string;
  commit: string;
  commitMessage: string;
  commitDate: string | null;
  syncedAt: string;
  source: Source;
  /** Changes when a setting that shapes the content changes, so the next sync rebuilds even at the same commit. */
  fingerprint: string;
  pages: number;
  warnings: string[];
}

export interface SyncState {
  snapshot: CurrentSnapshot | null;
  lastAttemptAt: string | null;
  lastSuccessAt: string | null;
  lastError: string | null;
  lastErrorAt: string | null;
  lastTrigger: string | null;
  durationMs: number | null;
}

export const emptyState = (): SyncState => ({ snapshot: null, lastAttemptAt: null, lastSuccessAt: null, lastError: null, lastErrorAt: null, lastTrigger: null, durationMs: null });

const statePath = (dataDir: string) => join(dataDir, "state.json");

let cache: { path: string; mtimeMs: number; checkedAt: number; value: SyncState } | null = null;

/** The sync state on disk, re-read when the file changes (checked at most once a second). */
export function readState(dataDir: string): SyncState {
  const path = statePath(dataDir);
  const now = Date.now();
  if (cache && cache.path === path && now - cache.checkedAt < 1000) return cache.value;
  try {
    const stat = statSync(path);
    if (cache && cache.path === path && cache.mtimeMs === stat.mtimeMs) { cache = { ...cache, checkedAt: now }; return cache.value; }
    const value = { ...emptyState(), ...(JSON.parse(readFileSync(path, "utf8")) as Partial<SyncState>) };
    cache = { path, mtimeMs: stat.mtimeMs, checkedAt: now, value };
    return value;
  } catch {
    cache = { path, mtimeMs: 0, checkedAt: now, value: emptyState() };
    return cache.value;
  }
}

/** Writes the state through a temporary file and a rename, so a reader never sees half of it. */
export function writeState(dataDir: string, state: SyncState): void {
  mkdirSync(dataDir, { recursive: true });
  const path = statePath(dataDir);
  const temp = `${path}.${process.pid}.tmp`;
  writeFileSync(temp, `${JSON.stringify(state, null, 1)}\n`, { mode: 0o600 });
  renameSync(temp, path);
  cache = null;
}
