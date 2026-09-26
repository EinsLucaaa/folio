"use client";

import { SearchIcon } from "lucide-react";

import { useSearch } from "@/components/site/search";

/** The search field in the header. It opens the command palette, which is also on Cmd/Ctrl+K. */
export function SearchButton() {
  const { open } = useSearch();
  return (
    <>
      <button type="button" onClick={open} className="hidden h-8 w-56 items-center gap-2 rounded-lg border bg-surface px-2.5 text-[13px] text-muted-foreground outline-none transition-colors hover:border-foreground/25 focus-visible:ring-2 focus-visible:ring-ring md:flex lg:w-64">
        <SearchIcon className="size-3.5" aria-hidden />
        <span className="flex-1 text-left">Search the docs</span>
        <kbd className="rounded border bg-background px-1.5 py-0.5 text-[10px]" suppressHydrationWarning>⌘K</kbd>
      </button>
      <button type="button" onClick={open} aria-label="Search the docs" className="grid size-8 place-items-center rounded-lg text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring md:hidden">
        <SearchIcon className="size-4" aria-hidden />
      </button>
    </>
  );
}
