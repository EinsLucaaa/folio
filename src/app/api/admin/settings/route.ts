import { checkSettingsRequest, saveSettings } from "@/lib/settings";

export const runtime = "nodejs";

/** Saves the settings from the admin wizard. Administrators only. */
export async function POST(request: Request) {
  const checked = await checkSettingsRequest(await request.json().catch(() => null));
  if (!checked.ok) return Response.json({ ok: false, message: checked.message }, { status: checked.status });
  const result = await saveSettings(checked.payload);
  return Response.json(result.ok ? { ok: true } : { ok: false, message: result.message }, { status: result.ok ? 200 : result.status, headers: { "Cache-Control": "no-store" } });
}
