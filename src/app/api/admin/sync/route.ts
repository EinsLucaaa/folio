import { getViewer } from "@/lib/auth";
import { requestSync } from "@/lib/sync/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** "Sync now" in the admin area. Runs a full rebuild and waits for the result. Administrators only. */
export async function POST() {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) return Response.json({ ok: false, message: "Only administrators can start a sync." }, { status: 403 });
  const outcome = await requestSync("admin", { force: true });
  return Response.json({ ok: outcome.status !== "error", outcome }, { headers: { "Cache-Control": "no-store" } });
}
