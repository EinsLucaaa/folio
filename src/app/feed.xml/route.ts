import { pageUrl } from "@/lib/content/links";
import { requestOrigin } from "@/lib/origin";
import { SITE } from "@/lib/site";
import { loadSnapshot } from "@/lib/sync/store";

export const dynamic = "force-dynamic";

const escape = (value: string) => value.replace(/[<>&"']/g, (char) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[char] as string);

/** An Atom feed of the pages that changed most recently, from the last-updated dates in the Git history. */
export async function GET() {
  const origin = await requestOrigin();
  const loaded = loadSnapshot();
  const snapshot = loaded?.snapshot;
  const title = snapshot?.site.title ?? SITE.name;
  const pages = Object.values(snapshot?.pages ?? {}).filter((page) => page.updated && !page.hidden && !page.redirect).sort((a, b) => (b.updated as string).localeCompare(a.updated as string)).slice(0, 30);
  const updated = pages[0]?.updated ?? snapshot?.commitDate ?? snapshot?.syncedAt ?? new Date(0).toISOString();
  const entries = pages.map((page) => `  <entry>
    <title>${escape(page.title)}</title>
    <link href="${escape(origin + pageUrl(page.path))}"/>
    <id>${escape(origin + pageUrl(page.path))}</id>
    <updated>${new Date(page.updated as string).toISOString()}</updated>${page.description ? `\n    <summary>${escape(page.description)}</summary>` : ""}
  </entry>`).join("\n");
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>${escape(title)}</title>
  <subtitle>Recently updated pages</subtitle>
  <link href="${escape(origin)}/feed.xml" rel="self"/>
  <link href="${escape(origin)}/"/>
  <id>${escape(origin)}/</id>
  <updated>${new Date(updated).toISOString()}</updated>
${entries}
</feed>
`;
  return new Response(xml, { headers: { "content-type": "application/atom+xml; charset=utf-8", "cache-control": "public, max-age=300" } });
}
