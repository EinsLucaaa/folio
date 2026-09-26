import { env, isConfigured } from "@/lib/env";
import type { RepoConfig } from "@/lib/git/git";
import { fingerprintOf, syncOnce, cleanTemp, type SyncOutcome } from "@/lib/sync/sync";
import { readState } from "@/lib/sync/state";

/** The repository settings as the sync code wants them. Null until a repository is configured. */
export function repoConfigFromEnv(): RepoConfig | null {
  if (!env.REPO_URL) return null;
  return {
    url: env.REPO_URL, branch: env.REPO_BRANCH, subfolder: env.REPO_SUBFOLDER, token: env.REPO_TOKEN, tokenUser: env.REPO_TOKEN_USER,
    deployKey: env.REPO_DEPLOY_KEY, depth: env.SYNC_DEPTH, allowPrivate: env.ALLOW_PRIVATE_HOSTS, allowFile: env.NODE_ENV !== "production",
  };
}

type Guard = { running: Promise<SyncOutcome> | null; queued: boolean; loop?: NodeJS.Timeout };
const guard = ((globalThis as unknown as { folioSync?: Guard }).folioSync ??= { running: null, queued: false });

export const isSyncing = (): boolean => guard.running !== null;

/**
 * Starts a sync, or joins the one that is running. A request that arrives while a sync is running is remembered and
 * runs once afterwards, so a burst of webhooks costs at most two syncs and never two at the same time.
 */
export function requestSync(trigger: string, options: { force?: boolean } = {}): Promise<SyncOutcome> {
  const repo = repoConfigFromEnv();
  if (!repo) return Promise.resolve({ status: "error", error: "No repository is configured." });
  if (guard.running) {
    guard.queued = true;
    return guard.running;
  }
  const run = (): Promise<SyncOutcome> => {
    const current = repoConfigFromEnv();
    if (!current) return Promise.resolve({ status: "error", error: "No repository is configured." });
    const promise = syncOnce({ repo: current, dataDir: env.DATA_DIR, trigger, force: options.force }).then((outcome) => {
      if (outcome.status === "error") console.error(`[folio] sync failed: ${outcome.error}`);
      else if (outcome.status === "updated") console.log(`[folio] synced ${outcome.commit.slice(0, 7)} “${outcome.message}”: ${outcome.pages} pages${outcome.warnings ? `, ${outcome.warnings} warnings` : ""}`);
      return outcome;
    });
    guard.running = promise;
    void promise.finally(() => {
      guard.running = null;
      if (guard.queued) { guard.queued = false; void requestSync("queued"); }
    });
    return promise;
  };
  return run();
}

/** Logged at start-up on a fresh install, so the person with access to the server can claim it. */
export async function announceSetup(): Promise<void> {
  if (isConfigured()) return;
  const { setupToken } = await import("@/lib/setup");
  console.log(`\n  Folio is not set up yet.\n  Open ${env.NEXT_PUBLIC_APP_URL}/setup and enter the setup code: ${setupToken()}\n`);
}

/**
 * The background loop, without a cron job. It syncs once at start-up, then checks every 15 seconds whether the sync
 * interval has passed. It also syncs at once when nothing has been served yet or the repository settings changed.
 */
export function startSyncLoop(): void {
  if (guard.loop) return;
  void cleanTemp(env.DATA_DIR).catch(() => undefined);
  const tick = () => {
    const repo = repoConfigFromEnv();
    if (!isConfigured() || !repo || guard.running) return;
    const state = readState(env.DATA_DIR);
    const last = state.lastAttemptAt ? Date.parse(state.lastAttemptAt) : 0;
    const age = Date.now() - last;
    const changed = state.snapshot ? state.snapshot.fingerprint !== fingerprintOf(repo) : true;
    const due = env.SYNC_INTERVAL_MINUTES > 0 && age >= env.SYNC_INTERVAL_MINUTES * 60_000;
    if ((changed && age >= 30_000) || due || (last === 0 && !state.snapshot)) void requestSync(changed ? "settings" : "interval");
  };
  setTimeout(tick, 500).unref();
  guard.loop = setInterval(tick, 15_000);
  guard.loop.unref();
}
