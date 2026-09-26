import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { buildSnapshot, prettify, slugSegment } from "@/lib/content/build";
import type { Snapshot } from "@/lib/content/types";

let dir = "";
let snapshot: Snapshot;

const write = async (path: string, content: string) => { await mkdir(dirname(join(dir, path)), { recursive: true }); await writeFile(join(dir, path), content); };

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "folio-build-"));
  await write("folio.json", JSON.stringify({ title: "Docs", accent: "#6366f1", logo: "assets/logo.svg", projects: [{ section: "haste" }, { section: "nope" }, { name: "Outside", href: "https://example.com", description: "External." }] }));
  await write("assets/logo.svg", "<svg xmlns='http://www.w3.org/2000/svg'/>");
  await write("index.md", "---\nlayout: projects\ntitle: Projects\n---\nWelcome to the docs. This paragraph describes the site.");
  await write("haste/_meta.json", JSON.stringify({ title: "Haste", order: 1, logo: "assets/logo.svg", banner: "assets/banner.svg", accent: "#e9a23b", items: ["index", "getting-started", "api"], titles: { api: "HTTP API" } }));
  await write("haste/assets/logo.svg", "<svg xmlns='http://www.w3.org/2000/svg'/>");
  await write("haste/assets/banner.svg", "<svg xmlns='http://www.w3.org/2000/svg'/>");
  await write("haste/index.md", "---\ndescription: Paste service.\n---\n# Haste\n\nOverview. See [start](./getting-started.md) and [gone](./gone.md).");
  await write("haste/getting-started.md", "# Getting started\n\n## Install\n\nRun it with Docker.\n");
  await write("haste/api.md", "---\norder: 1\n---\n# API\n\nText [x](../hush/index.md).");
  await write("haste/zzz.md", "---\nhidden: true\n---\n# Secret page\n\nhidden.");
  await write("haste/guides/_meta.json", JSON.stringify({ title: "Guides", icon: "book" }));
  await write("haste/guides/deploy.md", "# Deploy\n\nDeploy text.");
  await write("hush/index.md", "# Hush\n\nA secret sharing app for the whole team, in one paragraph.");
  await write("hush/_secret.md", "# nope");
  await write("hush/.hidden.md", "# nope");
  await write("api/x.md", "# Reserved");
  await write("README.md", "# Repository readme");
  await write("guide/README.md", "# Guide as index\n\nA folder without index.md uses its README.md as the page.");
  await write("Ünï çode.md", "# Unicode name");
  await symlink("/etc/hostname", join(dir, "link.md")).catch(() => undefined);
  snapshot = await buildSnapshot({
    root: dir, id: "test", source: { url: "https://github.com/a/b", branch: "main", subfolder: "" }, commit: "abc", commitMessage: "m", commitDate: null,
    dates: new Map([["haste/api.md", "2026-01-02T00:00:00Z"]]),
  });
});
afterAll(() => rm(dir, { recursive: true, force: true }));

describe("buildSnapshot", () => {
  it("maps files to page paths", () => {
    expect(Object.keys(snapshot.pages).sort()).toEqual(["", "Uni-code", "guide", "haste", "haste/api", "haste/getting-started", "haste/guides/deploy", "haste/zzz", "hush"]);
    expect(snapshot.files["haste/index.md"]).toBe("haste");
  });
  it("uses README.md as a folder page only when there is no index.md", () => {
    expect(snapshot.pages["readme"]).toBeUndefined();
    expect(snapshot.pages["guide"]?.title).toBe("Guide as index");
  });
  it("skips reserved names, dotfiles, underscore files and symlinks", () => {
    expect(snapshot.pages["api/x"]).toBeUndefined();
    expect(snapshot.pages["hush/_secret"]).toBeUndefined();
    expect(Object.keys(snapshot.files).some((file) => file.startsWith("link"))).toBe(false);
    expect(snapshot.warnings.join("\n")).toContain("reserved");
  });
  it("resolves titles from frontmatter, the first heading and the file name", () => {
    expect(snapshot.pages["haste/getting-started"]?.title).toBe("Getting started");
    expect(snapshot.pages["haste"]?.title).toBe("Haste");
    expect(snapshot.pages["Uni-code"]?.title).toBe("Unicode name");
    expect(prettify("git-sync_and-more")).toBe("Git sync and more");
    expect(slugSegment("Ünï çode.md")).toBe("Uni-code");
  });
  it("orders the tree with items, then order, then title, and hides hidden pages", () => {
    const haste = snapshot.tree.find((node) => node.kind === "folder" && node.path === "haste");
    if (haste?.kind !== "folder") throw new Error("no folder");
    expect(haste.children.map((child) => child.title)).toEqual(["Getting started", "HTTP API", "Guides"]);
    expect(JSON.stringify(snapshot.tree)).not.toContain("Secret page");
  });
  it("builds sections with logo, banner and accent", () => {
    expect(snapshot.sections.haste).toMatchObject({ title: "Haste", accent: "#e9a23b", logo: "/assets/haste/assets/logo.svg", banner: "/assets/haste/assets/banner.svg" });
    expect(snapshot.sections.hush?.title).toBe("Hush");
    expect(snapshot.sections.api).toBeUndefined();
  });
  it("takes the description from frontmatter or the first paragraph", () => {
    expect(snapshot.pages["haste"]?.description).toBe("Paste service.");
    expect(snapshot.pages["hush"]?.description).toContain("secret sharing app");
  });
  it("records the last-updated date from git, and null when unknown", () => {
    expect(snapshot.pages["haste/api"]?.updated).toBe("2026-01-02T00:00:00Z");
    expect(snapshot.pages["hush"]?.updated).toBeNull();
  });
  it("builds the project grid from folio.json, with warnings for bad entries", () => {
    expect(snapshot.site.projects?.map((project) => project.name)).toEqual(["Haste", "Outside"]);
    expect(snapshot.site.projects?.[0]).toMatchObject({ href: "/haste", accent: "#e9a23b" });
    expect(snapshot.warnings.join("\n")).toContain("“nope”");
    expect(snapshot.site).toMatchObject({ title: "Docs", accent: "#6366f1", logo: "/assets/assets/logo.svg" });
  });
  it("warns about broken links and indexes visible pages only", () => {
    expect(snapshot.warnings.join("\n")).toContain("./gone.md");
    expect(snapshot.search.pages["haste/zzz"]).toBeUndefined();
    expect(snapshot.search.pages["haste/api"]).toMatchObject({ t: "API", s: "Haste" });
    expect(snapshot.search.chunks.some((chunk) => chunk.p === "haste/getting-started" && chunk.a === "install" && chunk.x.includes("Docker"))).toBe(true);
  });
  it("lists the assets that may be served", () => {
    expect(snapshot.assets).toContain("haste/assets/banner.svg");
  });
});
