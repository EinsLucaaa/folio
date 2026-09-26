import { checkSetupRequest, finishSetup } from "@/lib/setup";

export const runtime = "nodejs";

/** Saves the wizard's settings. Only works until Folio is configured. */
export async function POST(request: Request) {
  const checked = checkSetupRequest(await request.json().catch(() => null));
  if (!checked.ok) return Response.json({ ok: false, message: checked.message }, { status: checked.status });
  const result = await finishSetup(checked.payload);
  return Response.json(result.ok ? { ok: true } : { ok: false, message: result.message }, { status: result.ok ? 200 : result.status, headers: { "Cache-Control": "no-store" } });
}
