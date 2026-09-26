import { pageUrl } from "@/lib/content/links";
import { orderedPages } from "@/lib/content/navigation";
import { requestOrigin } from "@/lib/origin";
import { bodyOf, loadSnapshot } from "@/lib/sync/store";


export const dynamic = "force-dynamic";

/** Every page as one Markdown file, for tools that prefer a single fetch. Each page starts with its title and address. */
export async function GET() {
  const origin = await requestOrigin();
  const loaded = loadSnapshot();
  if (!loaded) return new Response("No content has been synced yet.\n", { status: 503, headers: { "content-type": "text/plain; charset=utf-8" } });
  const { snapshot } = loaded;
  const parts = orderedPages(snapshot).map(({ path }) => {
    const page = snapshot.pages[path];
    if (!page) return "";
    const body = bodyOf(page).replace(/^\s*#[ \t][^\n]*\n?/, "").trim();
    return `# ${page.title}\n\nSource: ${origin}${pageUrl(path)}\n${page.description ? `\n> ${page.description}\n` : ""}\n${body}\n`;
  });
  return new Response(parts.filter(Boolean).join("\n---\n\n"), { headers: { "content-type": "text/markdown; charset=utf-8", "cache-control": "public, max-age=300" } });
}
