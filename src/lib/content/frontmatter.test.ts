import { describe, expect, it } from "vitest";

import { parseFrontmatter } from "@/lib/content/frontmatter";
import { parseFolderMeta, parseSiteConfig } from "@/lib/content/meta";

describe("parseFrontmatter", () => {
  it("reads the known keys and returns the body", () => {
    const source = "---\ntitle: Getting started\ndescription: Install it.\norder: 2\nicon: rocket\nhidden: true\nredirect: /other\n---\n# Heading\n\nText";
    const result = parseFrontmatter(source);
    expect(result.data).toEqual({ title: "Getting started", description: "Install it.", order: 2, icon: "rocket", hidden: true, redirect: "/other" });
    expect(result.body).toBe("# Heading\n\nText");
    expect(source.slice(result.bodyOffset)).toBe(result.body);
    expect(result.error).toBeNull();
  });
  it("handles files without frontmatter and with a byte order mark", () => {
    expect(parseFrontmatter("# Hello").data).toEqual({});
    expect(parseFrontmatter("﻿---\ntitle: A\n---\nx").data.title).toBe("A");
  });
  it("drops values of the wrong type and unknown keys instead of failing", () => {
    const result = parseFrontmatter("---\ntitle: 42\norder: high\nhidden: maybe\naccent: red\nfoo: bar\nlayout: projects\n---\nBody");
    expect(result.data).toEqual({ layout: "projects" });
  });
  it("keeps a valid accent colour only", () => {
    expect(parseFrontmatter("---\naccent: '#e9a23b'\n---\n").data.accent).toBe("#e9a23b");
    expect(parseFrontmatter("---\naccent: 'red;x'\n---\n").data.accent).toBeUndefined();
  });
  it("reports broken YAML but still returns the body", () => {
    const result = parseFrontmatter("---\ntitle: [unclosed\n---\nBody");
    expect(result.error).not.toBeNull();
    expect(result.body).toBe("Body");
  });
  it("does not treat a horizontal rule in the body as frontmatter", () => {
    expect(parseFrontmatter("Intro\n\n---\n\nMore").body).toBe("Intro\n\n---\n\nMore");
  });
});

describe("parseFolderMeta", () => {
  it("reads ordering, titles and looks", () => {
    const { meta, error } = parseFolderMeta(JSON.stringify({ title: "Haste", icon: "zap", order: 2, items: ["index", "api"], titles: { api: "API" }, accent: "#e9a23b", logo: "assets/logo.svg", collapsed: true, extra: 1 }));
    expect(error).toBeNull();
    expect(meta).toEqual({ title: "Haste", icon: "zap", order: 2, items: ["index", "api"], titles: { api: "API" }, accent: "#e9a23b", logo: "assets/logo.svg", collapsed: true });
  });
  it("survives bad JSON and bad types", () => {
    expect(parseFolderMeta("{nope").error).not.toBeNull();
    expect(parseFolderMeta("[]").error).not.toBeNull();
    expect(parseFolderMeta(JSON.stringify({ order: "x", items: "api", accent: "#zzz" })).meta).toEqual({});
  });
});

describe("parseSiteConfig", () => {
  it("returns defaults without a file", () => {
    expect(parseSiteConfig(null).site.nav).toEqual([]);
  });
  it("reads nav, footer, social and projects", () => {
    const { site, error } = parseSiteConfig(JSON.stringify({ title: "Docs", accent: "#6366f1", nav: [{ label: "GitHub", href: "https://github.com/x" }], footer: { text: "© Me", links: [{ label: "Licenses", href: "/licenses" }] }, social: [{ type: "github", href: "https://github.com/x" }], projects: [{ section: "haste" }], security: { contact: "mailto:a@b.co" } }));
    expect(error).toBeNull();
    expect(site.title).toBe("Docs");
    expect(site.nav).toHaveLength(1);
    expect(site.footer.links[0]?.label).toBe("Licenses");
    expect(site.projects).toEqual([{ section: "haste" }]);
    expect(site.securityContact).toBe("mailto:a@b.co");
  });
  it("reports invalid JSON", () => {
    expect(parseSiteConfig("{").error).toContain("folio.json");
  });
});
