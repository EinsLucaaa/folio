import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangleIcon, CheckCircle2Icon, CircleDashedIcon } from "lucide-react";

import { Brand } from "@/components/brand";
import { authEnabled, env } from "@/lib/env";
import { getViewer } from "@/lib/auth";
import { requestOrigin } from "@/lib/origin";
import { readState } from "@/lib/sync/state";
import { isSyncing } from "@/lib/sync/service";

import { SignInGate } from "./sign-in-gate";
import { SyncButton } from "./sync-button";

export const metadata: Metadata = { title: "Admin | Folio", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const stamp = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });
const when = (iso: string | null): string => (iso ? `${stamp.format(new Date(iso))} UTC` : "Never");
function ago(iso: string | null): string {
  if (!iso) return "";
  const seconds = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  if (seconds < 86_400) return `${Math.floor(seconds / 3600)} h ago`;
  return `${Math.floor(seconds / 86_400)} d ago`;
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="surface-card p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 truncate text-xl font-semibold tabular-nums">{value}</p>
      {hint ? <p className="mt-0.5 truncate text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export default async function AdminPage() {
  // Administrators are GitHub accounts listed in ADMIN_GITHUB_USERS. Without sign in there is no admin area.
  const preview = process.env.NODE_ENV !== "production" && process.env.FOLIO_DEV_ADMIN === "1";
  if (!authEnabled() && !preview) notFound();
  const viewer = await getViewer();
  if (!viewer) return <SignInGate />;
  if (!viewer.isAdmin) notFound();

  const state = readState(env.DATA_DIR);
  const snapshot = state.snapshot;
  const origin = await requestOrigin();
  const failing = state.lastError !== null;
  const status = failing ? "error" : snapshot ? "ok" : "waiting";
  const shownUrl = env.REPO_URL ?? "";

  return (
    <main className="min-h-dvh bg-background">
      <header className="flex h-14 items-center gap-3 border-b px-4">
        <Brand />
        <span className="font-mono text-xs text-muted-foreground">/ admin</span>
        <Link href="/" className="ml-auto text-xs text-muted-foreground hover:text-foreground">View site</Link>
        <Link href="/admin/settings" className="text-xs text-muted-foreground hover:text-foreground">Settings</Link>
        <span className="text-xs text-muted-foreground">{viewer.login}</span>
      </header>
      <div className="mx-auto max-w-5xl space-y-8 p-6">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-lg font-semibold">Sync</h1>
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${status === "ok" ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : status === "error" ? "border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400" : "text-muted-foreground"}`}>
            {status === "ok" ? <CheckCircle2Icon className="size-3.5" /> : status === "error" ? <AlertTriangleIcon className="size-3.5" /> : <CircleDashedIcon className="size-3.5" />}
            {isSyncing() ? "Syncing" : status === "ok" ? "Serving the latest sync" : status === "error" ? "Last sync failed" : "Waiting for the first sync"}
          </span>
        </div>

        {failing ? (
          <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm">
            <p className="font-medium text-red-600 dark:text-red-400">The last sync failed {ago(state.lastErrorAt)}.</p>
            <p className="mt-1 break-words font-mono text-xs text-foreground/80">{state.lastError}</p>
            <p className="mt-2 text-muted-foreground">{snapshot ? "Folio keeps serving the last good version." : "Nothing is served yet."}</p>
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Stat label="Last sync" value={ago(state.lastSuccessAt) || "Never"} hint={when(state.lastSuccessAt)} />
          <Stat label="Commit" value={snapshot ? snapshot.commit.slice(0, 7) : "None"} hint={snapshot?.commitMessage} />
          <Stat label="Pages" value={snapshot ? String(snapshot.pages) : "0"} hint={snapshot ? `${snapshot.warnings.length} ${snapshot.warnings.length === 1 ? "warning" : "warnings"}` : undefined} />
          <Stat label="Last attempt" value={ago(state.lastAttemptAt) || "Never"} hint={state.lastTrigger ? `${state.lastTrigger}${state.durationMs !== null ? ` · ${(state.durationMs / 1000).toFixed(1)} s` : ""}` : undefined} />
        </div>

        <SyncButton />

        <section className="surface-card divide-y">
          <h2 className="p-4 font-medium">Source</h2>
          {[
            ["Repository", shownUrl || "Not set"],
            ["Branch", env.REPO_SUBFOLDER ? `${env.REPO_BRANCH} / ${env.REPO_SUBFOLDER}` : env.REPO_BRANCH],
            ["Access", env.REPO_DEPLOY_KEY ? "Deploy key" : env.REPO_TOKEN ? "Access token" : "Public"],
            ["Interval", env.SYNC_INTERVAL_MINUTES === 0 ? "Off (webhook and manual only)" : `Every ${env.SYNC_INTERVAL_MINUTES} min`],
            ["Webhook", env.SYNC_SECRET ? `POST ${origin}/api/sync` : "Off"],
            ["Committed", snapshot ? when(snapshot.commitDate) : "Never"],
          ].map(([label, value]) => (
            <div key={label} className="flex flex-wrap justify-between gap-x-6 gap-y-1 px-4 py-2.5 text-sm"><span className="text-muted-foreground">{label}</span><span className="break-all font-mono text-xs sm:text-[13px]">{value}</span></div>
          ))}
        </section>

        <section>
          <h2 className="mb-3 font-medium">Warnings</h2>
          {snapshot && snapshot.warnings.length > 0 ? (
            <ul className="space-y-1.5 rounded-xl border p-4 text-sm">{snapshot.warnings.map((warning, index) => <li key={index} className="font-mono text-xs leading-relaxed text-muted-foreground">{warning}</li>)}</ul>
          ) : <p className="text-sm text-muted-foreground">None. Every link and image in the last sync resolved.</p>}
        </section>
      </div>
    </main>
  );
}
