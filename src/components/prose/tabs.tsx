"use client";

import { Children, useId, useState, type KeyboardEvent, type ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Neighbouring code blocks with a `tab="Name"` meta share one frame. The first tab shows first. */
export function CodeTabs({ labels, children }: { labels: string[]; children: ReactNode }) {
  const panels = Children.toArray(children);
  const [active, setActive] = useState(0);
  const id = useId();
  const move = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = (index + step + labels.length) % labels.length;
    setActive(next);
    document.getElementById(`${id}-tab-${next}`)?.focus();
  };
  return (
    <div className="code-tabs">
      <div role="tablist" aria-label="Code samples">
        {labels.map((label, index) => (
          <button
            key={`${label}-${index}`} type="button" role="tab" id={`${id}-tab-${index}`} aria-selected={active === index} aria-controls={`${id}-panel-${index}`} tabIndex={active === index ? 0 : -1}
            onClick={() => setActive(index)} onKeyDown={(event) => move(event, index)}
            className={cn("-mb-px rounded-t-md border border-b-0 border-transparent px-3 py-1.5 text-[13px] font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring", active === index && "border-border bg-surface text-foreground")}
          >
            {label}
          </button>
        ))}
      </div>
      {panels.map((panel, index) => (
        <div key={index} role="tabpanel" id={`${id}-panel-${index}`} aria-labelledby={`${id}-tab-${index}`} hidden={active !== index}>{panel}</div>
      ))}
    </div>
  );
}
