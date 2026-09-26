import { toHtml } from "hast-util-to-html";
import { visit } from "unist-util-visit";
import { describe, expect, it } from "vitest";

import { chunkTree, processMarkdown, type MarkdownContext } from "@/lib/content/markdown";

const files: Record<string, string> = { "guide/index.md": "guide", "guide/setup.md": "guide/setup", "index.md": "" };
const assets = new Set(["guide/shot.png"]);
const context = (over: Partial<MarkdownContext> = {}): MarkdownContext => ({ fromFile: "guide/index.md", title: "Guide", pageForFile: (file) => files[file], hasAsset: (file) => assets.has(file), ...over });
const html = async (markdown: string, over?: Partial<MarkdownContext>) => toHtml((await processMarkdown(markdown, context(over))).tree);

describe("sanitizer", () => {
  it("drops raw HTML, scripts and event handlers", async () => {
    const out = await html('Hello <script>alert(1)</script>\n\n<img src=x onerror="alert(1)">\n\n<iframe src="https://evil.example"></iframe>\n\n<div onclick="x()">click</div>');
    expect(out).not.toMatch(/<script|onerror|onclick|<iframe|alert\(1\)>/i);
  });
  it("removes dangerous link and image addresses", async () => {
    const out = await html("[a](javascript:alert(1)) [b](JaVaScRiPt:alert(1)) [c](data:text/html;base64,AAAA)\n\n![d](javascript:alert(1))");
    expect(out).not.toMatch(/javascript:/i);
    expect(out).not.toMatch(/data:text/i);
  });
  it("does not let a fence language or meta inject markup", async () => {
    const { tree } = await processMarkdown('```"><script>alert(1)</script> x=y\ncode\n```', context());
    const tags: string[] = [];
    visit(tree, "element", (node) => { tags.push(node.tagName); });
    expect(tags).not.toContain("script");
  });
  it("keeps GFM tables, task lists and strikethrough", async () => {
    const out = await html("| a | b |\n|---|---|\n| 1 | 2 |\n\n- [x] done\n- [ ] todo\n\n~~old~~");
    expect(out).toContain("<table>");
    expect(out).toContain('type="checkbox"');
    expect(out).toContain("<del>old</del>");
  });
});

describe("links and images", () => {
  it("resolves relative pages and images, and marks outside links", async () => {
    const out = await html("[setup](./setup.md#x) [out](https://example.com) ![shot](shot.png)");
    expect(out).toContain('href="/guide/setup#x"');
    expect(out).toContain('src="/assets/guide/shot.png"');
    expect(out).toContain('rel="noopener noreferrer"');
    expect(out).toContain('target="_blank"');
  });
  it("collects broken addresses", async () => {
    expect((await processMarkdown("[x](./nope.md) ![y](missing.png)", context())).broken).toEqual(["./nope.md", "missing.png"]);
  });
  it("puts two or more images in one paragraph side by side", async () => {
    const out = await html('![one](shot.png "First")\n![two](shot.png)\n\n![alone](shot.png)');
    expect(out).toContain('class="gallery"');
    expect(out.match(/<figure>/g)).toHaveLength(2);
    expect(out).toContain("<figcaption>First</figcaption>");
    expect(out).toContain('alone');
  });
  it("turns an image with a title into a figure with a caption", async () => {
    const out = await html('![alt](shot.png "The caption")\n\ninline ![alt](shot.png "kept") text');
    expect(out).toContain("<figure>");
    expect(out).toContain("<figcaption>The caption</figcaption>");
    expect(out.match(/<figure>/g)).toHaveLength(1);
  });
});

describe("callouts", () => {
  it("renders all five kinds with an optional title", async () => {
    for (const kind of ["NOTE", "TIP", "IMPORTANT", "WARNING", "CAUTION"]) {
      const out = await html(`> [!${kind}]\n> Body text`);
      expect(out).toContain(`data-callout="${kind.toLowerCase()}"`);
      expect(out).toContain("Body text");
    }
    expect(await html("> [!NOTE] Custom title\n> Body")).toContain("Custom title");
  });
  it("leaves ordinary blockquotes alone", async () => {
    expect(await html("> just a quote")).toContain("<blockquote>");
    expect(await html("> [!UNKNOWN]\n> x")).toContain("<blockquote>");
  });
});

describe("headings, tabs and code meta", () => {
  it("adds unique GitHub style ids and lists h2 to h4", async () => {
    const { headings, tree } = await processMarkdown("## Setup\n\n## Setup\n\n### Deep `dive`", context());
    expect(headings.map((item) => item.id)).toEqual(["setup", "setup-1", "deep-dive"]);
    expect(toHtml(tree)).toContain('id="setup-1"');
  });
  it("drops a first heading that repeats the page title", async () => {
    expect(await html("# Guide\n\ntext")).not.toContain("<h1");
    expect(await html("# Another\n\ntext")).toContain("<h1");
  });
  it("keeps the code meta and groups tabs", async () => {
    const out = await html('```ts title="a.ts" {1}\nx\n```\n\n```sh tab="npm"\nnpm i\n```\n\n```sh tab="pnpm"\npnpm i\n```');
    expect(out).toContain('data-meta="title=&#x22;a.ts&#x22; {1}"');
    expect(out).toContain('data-tabs');
    expect(out).toContain('data-tab-labels');
  });
});

describe("chunkTree", () => {
  it("splits at headings and skips the callout title", async () => {
    const { tree } = await processMarkdown("Intro text.\n\n## First\n\nBody one.\n\n> [!NOTE]\n> Careful\n\n## Second\n\n```sh\nnpm run dev\n```", context());
    const chunks = chunkTree(tree);
    expect(chunks.map((chunk) => chunk.heading?.id ?? "")).toEqual(["", "first", "second"]);
    expect(chunks[1]?.text).toBe("Body one. Careful");
    expect(chunks[2]?.text).toContain("npm run dev");
  });
});
