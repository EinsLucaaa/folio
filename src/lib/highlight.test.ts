import { describe, expect, it } from "vitest";

import { highlightLines, languageName, parseFenceMeta } from "@/lib/highlight";

describe("parseFenceMeta", () => {
  it("reads title, line ranges, line numbers and tab", () => {
    const meta = parseFenceMeta('title="app/page.tsx" {1,3-5} showLineNumbers tab="npm"');
    expect(meta.title).toBe("app/page.tsx");
    expect([...meta.highlight]).toEqual([1, 3, 4, 5]);
    expect(meta.lineNumbers).toBe(true);
    expect(meta.tab).toBe("npm");
  });
  it("handles empty and odd input", () => {
    expect(parseFenceMeta(undefined)).toEqual({ title: null, highlight: new Set(), lineNumbers: false, tab: null });
    expect([...parseFenceMeta("{0,x,2-1}").highlight]).toEqual([]);
    expect(parseFenceMeta("title=plain.txt").title).toBe("plain.txt");
  });
});

describe("highlightLines", () => {
  it("colours known languages with theme variables", async () => {
    const lines = await highlightLines("const a = 1;\nconsole.log(a);", "ts");
    expect(lines).toHaveLength(2);
    expect(lines[0]?.some((token) => token.color?.startsWith("var(--shiki-"))).toBe(true);
    expect(languageName("sh")).toBe("bash");
  });
  it("returns plain lines for unknown languages and huge input", async () => {
    expect(await highlightLines("a\nb", "nonsense")).toEqual([[{ content: "a" }], [{ content: "b" }]]);
    expect((await highlightLines("x".repeat(50), "ts", 10))[0]).toEqual([{ content: "x".repeat(50) }]);
  });
});
