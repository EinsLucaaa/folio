import { pageUrl } from "@/lib/content/links";
import { requestOrigin } from "@/lib/origin";
import { loadSnapshot } from "@/lib/sync/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Any page as Markdown: add `.md` to its address. `next.config.ts` rewrites `/guide/setup.md` to this route. The file
 * is returned as written, frontmatter included.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const loaded = loadSnapshot();
  const { path: segments } = await params;
  let path: string;
  try { path = segments.map(decodeURIComponent).join("/"); } catch { return new Response("Not found", { status: 404 }); }
  if (path === "index") path = "";
  else if (path.endsWith("/index")) path = path.slice(0, -"/index".length);
  const page = loaded && Object.hasOwn(loaded.snapshot.pages, path) ? loaded.snapshot.pages[path] : undefined;
  if (!page || page.redirect) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(page.raw, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, max-age=60",
      "X-Content-Type-Options": "nosniff",
      Link: `<${await requestOrigin()}${pageUrl(path)}>; rel="canonical"`,
      ...(page.hidden ? { "X-Robots-Tag": "noindex" } : {}),
    },
  });
}
