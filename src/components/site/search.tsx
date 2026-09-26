"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useTheme } from "next-themes";
import { ArrowLeftIcon, FileTextIcon, HashIcon, HomeIcon, MonitorIcon, MoonIcon, PaletteIcon, SunIcon } from "lucide-react";

import { CommandPalette, type CommandItem } from "@/components/motion/command-palette";
import { searchCommands } from "@/lib/command-search";
import { searchIndex, type SearchHit } from "@/lib/search";
import type { SearchIndex } from "@/lib/content/types";

export interface QuickLink { label: string; href: string; group: string }

const SearchContext = createContext<{ open: () => void }>({ open: () => undefined });
export const useSearch = () => useContext(SearchContext);

type Page = "root" | "theme";

function Marked({ text, marks }: { text: string; marks: [number, number][] }) {
  const parts: ReactNode[] = [];
  let at = 0;
  marks.forEach(([from, to], index) => {
    if (from < at) return;
    parts.push(text.slice(at, from), <mark key={index} className="rounded-sm bg-brand/25 text-foreground">{text.slice(from, to)}</mark>);
    at = to;
  });
  parts.push(text.slice(at));
  return <>{parts}</>;
}

const urlFor = (hit: SearchHit) => `${hit.path ? `/${hit.path.split("/").map(encodeURIComponent).join("/")}` : "/"}${hit.anchor ? `#${hit.anchor}` : ""}`;

/**
 * Full-text search in the beUI command palette. The index is fetched once, the first time the palette opens, and
 * searched in the browser. Cmd/Ctrl+K opens it from anywhere.
 */
export function SearchProvider({ snapshotId, links, children }: { snapshotId: string | null; links: QuickLink[]; children: ReactNode }) {
  const router = useRouter();
  const { setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState<Page>("root");
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState<SearchIndex | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!open || index || failed || !snapshotId) return;
    let live = true;
    fetch(`/search-index.json?v=${snapshotId}`)
      .then((response) => (response.ok ? (response.json() as Promise<SearchIndex>) : Promise.reject(new Error("no index"))))
      .then((data) => { if (live) setIndex(data); })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [open, index, failed, snapshotId]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") { event.preventDefault(); setOpen((current) => !current); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const go = useCallback((href: string) => () => { router.push(href); }, [router]);

  const commands = useMemo<CommandItem[]>(() => [
    ...links.map((link): CommandItem => ({ id: `link-${link.href}`, label: link.label, group: link.group, icon: link.href === "/" ? HomeIcon : FileTextIcon, onSelect: go(link.href) })),
    { id: "page-theme", label: "Change theme…", group: "Appearance", icon: PaletteIcon, keywords: ["dark", "light", "colors", "system"], onSelect: () => { setPage("theme"); return false; } },
  ], [links, go]);

  const themePage = useMemo<CommandItem[]>(() => [
    { id: "back", label: "Back", group: "Navigate", icon: ArrowLeftIcon, onSelect: () => { setPage("root"); return false; } },
    { id: "theme-system", label: "Use the system theme", group: "Theme", icon: MonitorIcon, onSelect: () => setTheme("system") },
    { id: "theme-dark", label: "Dark", group: "Theme", icon: MoonIcon, onSelect: () => setTheme("dark") },
    { id: "theme-light", label: "Light", group: "Theme", icon: SunIcon, onSelect: () => setTheme("light") },
  ], [setTheme]);

  const items = useMemo<CommandItem[]>(() => {
    if (page === "theme") return themePage;
    const text = query.trim();
    if (!text) return commands;
    const hits = index ? searchIndex(index, text, 10) : [];
    const results = hits.map((hit, position): CommandItem => ({
      id: `hit-${position}-${hit.path}-${hit.anchor}`,
      label: hit.heading ? `${hit.title}  ›  ${hit.heading}` : hit.title,
      group: hit.section || "Results",
      icon: hit.heading ? HashIcon : FileTextIcon,
      description: hit.snippet.text ? <Marked text={hit.snippet.text} marks={hit.snippet.marks} /> : undefined,
      onSelect: go(urlFor(hit)),
    }));
    return [...results, ...searchCommands(commands, text)];
  }, [page, themePage, commands, query, index, go]);

  const value = useMemo(() => ({ open: () => setOpen(true) }), []);
  const empty = page === "theme" ? "No results found." : failed ? "Search is not available right now." : !index && query.trim() ? "Searching…" : "No results found.";

  return (
    <SearchContext.Provider value={value}>
      {children}
      <CommandPalette
        key={page}
        items={items}
        open={open}
        filter={false}
        onOpenChange={(next) => { if (!next) setPage("root"); setOpen(next); }}
        onQueryChange={setQuery}
        shortcut=""
        placeholder={page === "theme" ? "Choose a theme…" : "Search the docs…"}
        emptyMessage={empty}
      />
    </SearchContext.Provider>
  );
}
