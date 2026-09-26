/**
 * Two themes only: Graphite (dark) and Paper (light). They follow the system and the toggle switches between them.
 * The accent is the one colour that stands out. It comes from folio.json or the section and is set with the
 * `--site-accent` variable; the light theme darkens it so it stays readable on paper.
 */
export type Palette = { bg: string; surface: string; toolbar: string; hover: string; popover: string; fg: string; muted: string; border: string };
export type ThemeDef = { id: "graphite" | "paper"; name: string; dark: boolean; palette: Palette };

export const THEMES: readonly ThemeDef[] = [
  { id: "graphite", name: "Dark", dark: true, palette: { bg: "#0b0b0c", surface: "#0e0e10", toolbar: "#121214", hover: "#1c1c1f", popover: "#161618", fg: "#ececee", muted: "#9b9ba3", border: "#ffffff17" } },
  { id: "paper", name: "Light", dark: false, palette: { bg: "#f6f4ee", surface: "#fffdf8", toolbar: "#faf8f2", hover: "#efece3", popover: "#fffdf8", fg: "#1f1d1a", muted: "#6f6a60", border: "#e4dfd3" } },
];

export const DEFAULT_DARK = "graphite";
export const DEFAULT_LIGHT = "paper";

/** next-themes names the two system-resolvable themes "dark" and "light"; these map them to a real theme id. */
export const THEME_ATTRIBUTE_VALUES: Record<string, string> = { dark: DEFAULT_DARK, light: DEFAULT_LIGHT };
export const THEME_NAMES: string[] = ["light", "dark"];

const css = (t: ThemeDef): string => {
  const p = t.palette;
  const vars: Record<string, string> = {
    background: p.bg, foreground: p.fg, surface: p.surface, toolbar: p.toolbar,
    card: p.surface, "card-foreground": p.fg, popover: p.popover, "popover-foreground": p.fg,
    primary: p.fg, "primary-foreground": p.bg, secondary: p.hover, "secondary-foreground": p.fg,
    muted: p.hover, "muted-foreground": p.muted, accent: p.hover, "accent-foreground": p.fg,
    destructive: t.dark ? "#f87171" : "#dc2626", border: p.border, input: p.border,
  };
  const selector = t.id === DEFAULT_DARK ? `:root,[data-theme="${t.id}"]` : `[data-theme="${t.id}"]`;
  return `${selector}{${Object.entries(vars).map(([k, v]) => `--${k}:${v}`).join(";")};color-scheme:${t.dark ? "dark" : "light"}}`;
};

/** All theme variables as one stylesheet, rendered once in the document head. */
export const themeCss = (): string => THEMES.map(css).join("\n");

/** A `#rgb`, `#rrggbb` or `#rrggbbaa` colour, or null. Only this shape ever reaches a style attribute. */
export function safeColor(value: unknown): string | null {
  return typeof value === "string" && /^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(value.trim()) ? value.trim() : null;
}
