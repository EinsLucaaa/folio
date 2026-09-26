import { checkSetupRequest, probeRepo, toConfig } from "@/lib/setup";

export const runtime = "nodejs";

/** Tries the repository settings from the wizard without saving anything. */
export async function POST(request: Request) {
  const checked = checkSetupRequest(await request.json().catch(() => null));
  if (!checked.ok) return Response.json({ ok: false, message: checked.message }, { status: checked.status });
  const result = await probeRepo(toConfig(checked.payload));
  return Response.json(result, { headers: { "Cache-Control": "no-store" } });
}
