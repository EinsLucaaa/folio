import { loadSnapshot } from "@/lib/sync/store";

export const dynamic = "force-dynamic";

/** For container health checks and monitors. It answers even before the first sync. */
export async function GET() {
  return Response.json({ ok: true, synced: loadSnapshot() !== null }, { headers: { "Cache-Control": "no-store" } });
}
