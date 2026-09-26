import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { Snapshot } from "@/lib/content/types";
import { env } from "@/lib/env";
import { readState } from "@/lib/sync/state";

export interface Loaded { snapshot: Snapshot; contentRoot: string; dir: string }

const globalStore = globalThis as unknown as { folioSnapshot?: { dir: string; id: string; value: Snapshot } };

/**
 * The version of the site that is being served: the snapshot the state file points at, or null before the first
 * successful sync. It is loaded once and reused until the state file points somewhere else.
 */
export function loadSnapshot(dataDir: string = env.DATA_DIR): Loaded | null {
  const state = readState(dataDir);
  if (!state.snapshot) return null;
  const { id, source } = state.snapshot;
  const dir = join(dataDir, "snapshots", id);
  let cached = globalStore.folioSnapshot;
  if (!cached || cached.id !== id || cached.dir !== dir) {
    try { cached = { dir, id, value: JSON.parse(readFileSync(join(dir, "snapshot.json"), "utf8")) as Snapshot }; } catch { return null; }
    globalStore.folioSnapshot = cached;
  }
  return { snapshot: cached.value, dir, contentRoot: source.subfolder ? join(dir, "repo", source.subfolder) : join(dir, "repo") };
}

export const bodyOf = (page: { raw: string; bodyOffset: number }): string => page.raw.slice(page.bodyOffset);
