"use client";

import { MoonIcon, SunIcon } from "lucide-react";
import { useTheme } from "next-themes";

import { Button } from "@/components/ui/button";
import { useHydrated } from "@/lib/hooks/use-hydrated";

/** Switches between the dark and the light theme. The site follows the system until this is used. */
export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const hydrated = useHydrated();
  const dark = hydrated ? resolvedTheme !== "light" : true;
  return (
    <Button variant="ghost" size="icon-sm" aria-label={dark ? "Switch to the light theme" : "Switch to the dark theme"} onClick={() => setTheme(dark ? "light" : "dark")} suppressHydrationWarning>
      {dark ? <SunIcon /> : <MoonIcon />}
    </Button>
  );
}
