import { webBase, parseRepoUrl } from "@/lib/git/repo-url";
import { requestOrigin } from "@/lib/origin";
import { loadSnapshot } from "@/lib/sync/store";

export const dynamic = "force-dynamic";

/**
 * RFC 9116. The contact comes from `security.contact` in folio.json. Without it, a site whose content lives on GitHub
 * points to that repository's private security advisories. Otherwise there is no file.
 */
export async function GET() {
  const snapshot = loadSnapshot()?.snapshot;
  let contact = snapshot?.site.securityContact ?? null;
  if (!contact && snapshot) {
    const parsed = parseRepoUrl(snapshot.source.url);
    const base = parsed.ok ? webBase(parsed.repo) : null;
    if (base?.host === "github") contact = `${base.base}/security/advisories/new`;
  }
  if (!contact) return new Response("Not found", { status: 404 });
  const origin = await requestOrigin();
  const expires = new Date(Date.now() + 365 * 86_400_000).toISOString();
  return new Response([`Contact: ${contact}`, `Expires: ${expires}`, "Preferred-Languages: en", `Canonical: ${origin}/.well-known/security.txt`, ""].join("\n"), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=86400" } });
}
