import { loadSnapshot } from "@/lib/sync/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The search index built at sync time. The page asks for it with `?v=<snapshot id>`, so each version caches on its own. */
export async function GET(request: Request) {
  const loaded = loadSnapshot();
  if (!loaded) return Response.json({ error: { code: "NOT_SYNCED", message: "No content has been synced yet." } }, { status: 503, headers: { "Cache-Control": "no-store" } });
  const versioned = new URL(request.url).searchParams.get("v") === loaded.snapshot.id;
  return new Response(JSON.stringify(loaded.snapshot.search), { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": versioned ? "public, max-age=31536000, immutable" : "public, max-age=60" } });
}
