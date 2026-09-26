import { pageUrl } from "@/lib/content/links";
import { orderedPages } from "@/lib/content/navigation";
import { requestOrigin } from "@/lib/origin";
import { SITE } from "@/lib/site";
import { loadSnapshot } from "@/lib/sync/store";

export const dynamic = "force-dynamic";

const md = (path: string) => (path ? `${pageUrl(path)}.md` : "/index.md");

/** llms.txt: a map of the site for language models, with a link to the Markdown version of every page. */
export async function GET() {
  const origin = await requestOrigin();
  const loaded = loadSnapshot();
  if (!loaded) return new Response(`# ${SITE.name}\n\n> No content has been synced yet.\n`, { headers: { "content-type": "text/plain; charset=utf-8" } });
  const { snapshot } = loaded;
  const lines = [`# ${snapshot.site.title}`, ""];
  if (snapshot.site.description) lines.push(`> ${snapshot.site.description}`, "");
  const groups = new Map<string, string[]>();
  for (const { path, section } of orderedPages(snapshot)) {
    const page = snapshot.pages[path];
    if (!page) continue;
    const list = groups.get(section) ?? [];
    list.push(`- [${page.title}](${origin}${md(path)})${page.description ? `: ${page.description}` : ""}`);
    groups.set(section, list);
  }
  for (const [section, items] of groups) {
    lines.push(`## ${section ? (snapshot.sections[section]?.title ?? section) : "Pages"}`, "", ...items, "");
  }
  lines.push("## Optional", "", `- [All pages in one file](${origin}/llms-full.txt)`, `- [Sitemap](${origin}/sitemap.xml)`, `- [Feed of recent changes](${origin}/feed.xml)`, "");
  return new Response(lines.join("\n"), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=300" } });
}
