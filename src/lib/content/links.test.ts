import { describe, expect, it } from "vitest";

import { joinContentPath, resolveHref, type LinkContext } from "@/lib/content/links";

const files: Record<string, string> = { "index.md": "", "haste/index.md": "haste", "haste/getting-started.md": "haste/getting-started", "hush/api.md": "hush/api", "guide/README.md": "guide" };
const assets = new Set(["haste/assets/shot one.png", "assets/logo.svg", "haste/assets/banner.svg"]);
const at = (fromFile: string): LinkContext => ({ fromFile, pageForFile: (file) => files[file], hasAsset: (file) => assets.has(file) });

describe("joinContentPath", () => {
  it("resolves dot segments and refuses to leave the root", () => {
    expect(joinContentPath("a/b", "../c.md")).toBe("a/c.md");
    expect(joinContentPath("", "./x/./y")).toBe("x/y");
    expect(joinContentPath("a", "../../etc/passwd")).toBeNull();
    expect(joinContentPath("", "..")).toBeNull();
  });
});

describe("resolveHref", () => {
  it("resolves relative page links from the file's folder", () => {
    expect(resolveHref("./getting-started.md", at("haste/index.md"))).toEqual({ href: "/haste/getting-started", kind: "page" });
    expect(resolveHref("getting-started", at("haste/index.md"))).toEqual({ href: "/haste/getting-started", kind: "page" });
    expect(resolveHref("../hush/api.md#create", at("haste/getting-started.md"))).toEqual({ href: "/hush/api#create", kind: "page" });
    expect(resolveHref("../guide", at("haste/index.md")).href).toBe("/guide");
    expect(resolveHref("../index.md", at("haste/index.md")).href).toBe("/");
  });
  it("treats a leading slash as content-root relative", () => {
    expect(resolveHref("/hush/api.md", at("haste/index.md")).href).toBe("/hush/api");
  });
  it("resolves images and files to /assets with encoding", () => {
    expect(resolveHref("assets/shot one.png", at("haste/index.md"))).toEqual({ href: "/assets/haste/assets/shot%20one.png", kind: "asset" });
    expect(resolveHref("../assets/logo.svg", at("haste/index.md")).href).toBe("/assets/assets/logo.svg");
  });
  it("keeps anchors and external links, and drops unsafe schemes", () => {
    expect(resolveHref("#usage", at("index.md"))).toEqual({ href: "#usage", kind: "anchor" });
    expect(resolveHref("https://example.com/x", at("index.md")).kind).toBe("external");
    expect(resolveHref("mailto:a@b.co", at("index.md")).kind).toBe("external");
    expect(resolveHref("//cdn.example.com/x.png", at("index.md")).href).toBe("https://cdn.example.com/x.png");
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "vbscript:x", "file:///etc/passwd", "JaVaScRiPt:alert(1)"]) expect(resolveHref(bad, at("index.md")), bad).toEqual({ href: "#", kind: "unsafe" });
  });
  it("cannot escape the content root", () => {
    for (const bad of ["../../etc/passwd", "../../../x.md", "..\\..\\x", "%2e%2e/%2e%2e/etc/passwd", "a/%00.png"]) expect(resolveHref(bad, at("haste/index.md")).kind, bad).toBe("broken");
  });
  it("reports missing targets as broken", () => {
    expect(resolveHref("./missing.md", at("haste/index.md")).kind).toBe("broken");
  });
});
