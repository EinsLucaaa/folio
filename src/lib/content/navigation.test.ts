import { describe, expect, it } from "vitest";

import { breadcrumbs, editUrl, flattenTree, prevNext, sidebarTree } from "@/lib/content/navigation";
import type { PageEntry, Snapshot, TreeNode } from "@/lib/content/types";

const page = (path: string, title: string, section: string, over: Partial<PageEntry> = {}): PageEntry => ({ path, file: `${path || "index"}.md`, title, description: null, order: null, icon: null, hidden: false, redirect: null, layout: null, logo: null, banner: null, accent: null, updated: null, section, raw: "", bodyOffset: 0, headings: [], ...over });
const tree: TreeNode[] = [
  { kind: "folder", path: "haste", title: "Haste", icon: null, indexPath: "haste", collapsed: false, children: [
    { kind: "page", path: "haste/start", title: "Start", icon: null },
    { kind: "folder", path: "haste/guides", title: "Guides", icon: null, indexPath: null, collapsed: false, children: [{ kind: "page", path: "haste/guides/deploy", title: "Deploy", icon: null }] },
    { kind: "page", path: "haste/api", title: "API", icon: null },
  ] },
  { kind: "folder", path: "hush", title: "Hush", icon: null, indexPath: "hush", collapsed: false, children: [{ kind: "page", path: "hush/start", title: "Start", icon: null }] },
];
const snapshot = {
  tree,
  pages: Object.fromEntries([page("haste", "Haste", "haste"), page("haste/start", "Start", "haste"), page("haste/guides/deploy", "Deploy", "haste"), page("haste/api", "API", "haste"), page("hush", "Hush", "hush"), page("hush/start", "Start", "hush")].map((entry) => [entry.path, entry])),
  folders: { haste: { title: "Haste", indexPath: "haste" }, "haste/guides": { title: "Guides", indexPath: null } },
  source: { url: "https://github.com/EinsLucaaa/docs.git", branch: "main", subfolder: "" },
  site: { editUrl: null },
} as unknown as Snapshot;

describe("navigation", () => {
  it("flattens in reading order", () => {
    expect(flattenTree(sidebarTree(snapshot, "haste"), snapshot).map((item) => item.path)).toEqual(["haste/start", "haste/guides/deploy", "haste/api"]);
  });
  it("finds previous and next inside a section, starting from the section page", () => {
    expect(prevNext(snapshot, snapshot.pages["haste/start"] as PageEntry)).toEqual({ prev: { path: "haste", title: "Haste" }, next: { path: "haste/guides/deploy", title: "Deploy" } });
    expect(prevNext(snapshot, snapshot.pages["haste/api"] as PageEntry).next).toBeNull();
    expect(prevNext(snapshot, snapshot.pages["hush/start"] as PageEntry).prev?.path).toBe("hush");
  });
  it("builds breadcrumbs, linking only folders that have a page", () => {
    expect(breadcrumbs(snapshot, "haste/guides/deploy", "Docs")).toEqual([
      { label: "Docs", href: "/" }, { label: "Haste", href: "/haste" }, { label: "Guides", href: null }, { label: "Deploy", href: null },
    ]);
  });
});

describe("editUrl", () => {
  const at = (url: string, subfolder = "", template: string | null = null) => editUrl({ source: { url, branch: "main", subfolder }, site: { editUrl: template } as Snapshot["site"] }, "haste/start.md");
  it("derives GitHub, GitLab and Codeberg addresses from the repository", () => {
    expect(at("https://github.com/EinsLucaaa/docs.git")).toBe("https://github.com/EinsLucaaa/docs/edit/main/haste/start.md");
    expect(at("ssh://git@github.com/EinsLucaaa/docs.git", "content")).toBe("https://github.com/EinsLucaaa/docs/edit/main/content/haste/start.md");
    expect(at("https://gitlab.com/g/p")).toBe("https://gitlab.com/g/p/-/edit/main/haste/start.md");
    expect(at("https://codeberg.org/u/r")).toBe("https://codeberg.org/u/r/_edit/main/haste/start.md");
  });
  it("has no link for other hosts, and honours a template", () => {
    expect(at("https://git.example.com/a/b")).toBeNull();
    expect(at("https://git.example.com/a/b", "", "https://git.example.com/a/b/-/edit/dev/{path}")).toBe("https://git.example.com/a/b/-/edit/dev/haste/start.md");
    expect(at("https://github.com/a/b", "", "javascript:alert(1)")).toBeNull();
  });
});
