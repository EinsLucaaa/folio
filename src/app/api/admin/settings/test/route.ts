import { checkSettingsRequest, testSettings } from "@/lib/settings";

export const runtime = "nodejs";

/** Tries the repository settings without saving. Administrators only. */
export async function POST(request: Request) {
  const checked = await checkSettingsRequest(await request.json().catch(() => null));
  if (!checked.ok) return Response.json({ ok: false, message: checked.message }, { status: checked.status });
  return Response.json(await testSettings(checked.payload), { headers: { "Cache-Control": "no-store" } });
}
