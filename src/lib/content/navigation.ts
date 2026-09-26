import { pageUrl } from "@/lib/content/links";
import type { PageEntry, Snapshot, TreeNode } from "@/lib/content/types";
import { parseRepoUrl, webBase } from "@/lib/git/repo-url";

export interface NavPage { path: string; title: string }

/** Every page of a tree in reading order: a folder's own page first, then its children. */
export function flattenTree(nodes: TreeNode[], snapshot: Pick<Snapshot, "pages">): NavPage[] {
  const out: NavPage[] = [];
  for (const node of nodes) {
    if (node.kind === "page") { out.push({ path: node.path, title: node.title }); continue; }
    if (node.indexPath !== null) out.push({ path: node.indexPath, title: snapshot.pages[node.indexPath]?.title ?? node.title });
    out.push(...flattenTree(node.children, snapshot));
  }
  return out;
}

/** The tree the sidebar shows for a section: the section's own folder, or the root when the page is in no section. */
export function sidebarTree(snapshot: Snapshot, section: string): TreeNode[] {
  if (!section) return snapshot.tree;
  const folder = snapshot.tree.find((node) => node.kind === "folder" && node.path === section);
  return folder?.kind === "folder" ? folder.children : [];
}

/** The page before and after this one in the section's reading order. Redirects are skipped. */
export function prevNext(snapshot: Snapshot, page: PageEntry): { prev: NavPage | null; next: NavPage | null } {
  const tree = sidebarTree(snapshot, page.section);
  const order = [...(page.section && snapshot.pages[page.section] ? [{ path: page.section, title: snapshot.pages[page.section]?.title ?? "" }] : []), ...flattenTree(tree, snapshot)]
    .filter((item) => !snapshot.pages[item.path]?.redirect);
  const at = order.findIndex((item) => item.path === page.path);
  if (at === -1) return { prev: null, next: null };
  return { prev: order[at - 1] ?? null, next: order[at + 1] ?? null };
}

export interface Crumb { label: string; href: string | null }

/** Home, then every folder above the page. The page itself is the last crumb without a link. */
export function breadcrumbs(snapshot: Snapshot, path: string, homeLabel: string): Crumb[] {
  const crumbs: Crumb[] = [{ label: homeLabel, href: "/" }];
  if (!path) return crumbs;
  const parts = path.split("/");
  for (let index = 1; index < parts.length; index += 1) {
    const folder = parts.slice(0, index).join("/");
    const entry = snapshot.folders[folder];
    if (entry) crumbs.push({ label: entry.title, href: entry.indexPath !== null ? pageUrl(folder) : null });
  }
  crumbs.push({ label: snapshot.pages[path]?.title ?? snapshot.folders[path]?.title ?? parts[parts.length - 1] ?? path, href: null });
  return crumbs;
}

/**
 * The link to edit a page in the repository's web editor. It comes from `editUrl` in folio.json, or from the repository
 * address for GitHub, GitLab and Codeberg. Other hosts get no link.
 */
export function editUrl(snapshot: Pick<Snapshot, "source" | "site">, file: string): string | null {
  const repoPath = snapshot.source.subfolder ? `${snapshot.source.subfolder}/${file}` : file;
  const template = snapshot.site.editUrl;
  if (template) return /^https:\/\//.test(template) ? template.replace("{path}", repoPath.split("/").map(encodeURIComponent).join("/")).replace("{file}", file) : null;
  const parsed = parseRepoUrl(snapshot.source.url);
  if (!parsed.ok) return null;
  const base = webBase(parsed.repo);
  if (!base) return null;
  const encoded = repoPath.split("/").map(encodeURIComponent).join("/");
  const branch = snapshot.source.branch.split("/").map(encodeURIComponent).join("/");
  if (base.host === "github") return `${base.base}/edit/${branch}/${encoded}`;
  if (base.host === "gitlab") return `${base.base}/-/edit/${branch}/${encoded}`;
  return `${base.base}/_edit/${branch}/${encoded}`;
}

/** Pages in the order a reader meets them: root pages, then each section with its own page first. */
export function orderedPages(snapshot: Snapshot): { path: string; section: string }[] {
  const seen = new Set<string>();
  const out: { path: string; section: string }[] = [];
  const add = (path: string, section: string) => {
    const page = snapshot.pages[path];
    if (!page || page.hidden || page.redirect || seen.has(path)) return;
    seen.add(path);
    out.push({ path, section });
  };
  add("", "");
  for (const node of snapshot.tree) {
    if (node.kind === "page") { add(node.path, ""); continue; }
    add(node.path, node.path);
    for (const item of flattenTree(node.children, snapshot)) add(item.path, node.path);
  }
  return out;
}

