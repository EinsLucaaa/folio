"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { RefreshCwIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

type Outcome = { ok: boolean; outcome?: { status: string; error?: string; commit?: string; message?: string } };

/** Runs a full sync and waits for it. The status on the page refreshes when it is done. */
export function SyncButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const run = async () => {
    setBusy(true); setNote(null);
    try {
      const response = await fetch("/api/admin/sync", { method: "POST" });
      const data = (await response.json()) as Outcome;
      setNote(data.outcome?.status === "error" ? (data.outcome.error ?? "The sync failed.") : data.outcome?.status === "unchanged" ? "Already up to date. Rebuilt from the same commit." : "Synced.");
    } catch {
      setNote("The server did not answer.");
    }
    setBusy(false);
    router.refresh();
  };
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button onClick={() => void run()} disabled={busy}><RefreshCwIcon className={busy ? "animate-spin" : undefined} />{busy ? "Syncing…" : "Sync now"}</Button>
      {note ? <p role="status" className="text-sm text-muted-foreground">{note}</p> : null}
    </div>
  );
}
