import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { safeColor, THEMES, themeCss } from "@/lib/themes";

describe("themes", () => {
  it("ships exactly a dark and a light theme", () => {
    expect(THEMES.map((t) => [t.id, t.dark])).toEqual([["graphite", true], ["paper", false]]);
  });
  it("keeps the Tailwind dark variant in sync", () => {
    const css = readFileSync("src/app/globals.css", "utf8");
    for (const theme of THEMES.filter((t) => t.dark)) expect(css).toContain(`data-theme="${theme.id}"`);
  });
  it("emits variables for both themes", () => {
    expect(themeCss()).toContain('[data-theme="paper"]{');
  });
  it("only accepts hex colours", () => {
    expect(safeColor("#6366f1")).toBe("#6366f1");
    expect(safeColor("red; background:url(x)")).toBeNull();
    expect(safeColor("#12")).toBeNull();
    expect(safeColor(4)).toBeNull();
  });
});
