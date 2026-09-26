"use client";

import { ThemeProvider } from "next-themes";

import { THEME_ATTRIBUTE_VALUES, THEME_NAMES } from "@/lib/themes";
import { TooltipProvider } from "@/components/ui/tooltip";

// next-themes needs every name in the map: "dark" and "light" resolve to the two real themes.
const THEME_VALUES = Object.fromEntries(THEME_NAMES.map((name) => [name, THEME_ATTRIBUTE_VALUES[name] ?? name]));

/** Follows the system theme until a visitor uses the toggle. */
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="data-theme" themes={THEME_NAMES} value={THEME_VALUES} defaultTheme="system" storageKey="theme" enableSystem disableTransitionOnChange>
      <TooltipProvider>{children}</TooltipProvider>
    </ThemeProvider>
  );
}
