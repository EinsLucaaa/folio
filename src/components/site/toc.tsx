"use client";

import { useEffect, useState } from "react";

import type { Heading } from "@/lib/content/types";
import { cn } from "@/lib/utils";

/** "On this page": the h2 to h4 headings, with the one being read highlighted. */
export function Toc({ headings, className }: { headings: Heading[]; className?: string }) {
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    const elements = headings.map((heading) => document.getElementById(heading.id)).filter((element): element is HTMLElement => Boolean(element));
    if (elements.length === 0) return;
    const visible = new Set<string>();
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) { if (entry.isIntersecting) visible.add(entry.target.id); else visible.delete(entry.target.id); }
      const first = elements.find((element) => visible.has(element.id));
      if (first) setActive(first.id);
    }, { rootMargin: "-80px 0px -65% 0px" });
    elements.forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [headings]);
  if (headings.length === 0) return null;
  return (
    <nav aria-label="On this page" data-toc className={className}>
      <p className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">On this page</p>
      <ul className="space-y-0.5 border-l text-[13px]">
        {headings.map((heading) => (
          <li key={heading.id}>
            <a href={`#${heading.id}`} aria-current={active === heading.id ? "location" : undefined} style={{ paddingLeft: `${0.75 + (heading.depth - 2) * 0.75}rem` }} className={cn("-ml-px block border-l border-transparent py-1 pr-2 leading-snug transition-colors", active === heading.id ? "border-brand text-brand" : "text-muted-foreground hover:text-foreground")}>
              {heading.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
