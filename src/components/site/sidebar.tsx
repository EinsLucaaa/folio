"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ArrowLeftIcon, ChevronRightIcon } from "lucide-react";

import { Mark } from "@/components/brand";
import { NavIcon } from "@/lib/icons";
import { pageUrl } from "@/lib/content/links";
import type { TreeNode } from "@/lib/content/types";
import { cn } from "@/lib/utils";

const rowClass = "flex min-w-0 flex-1 items-center gap-2 rounded-md px-2.5 py-1.5 text-[13.5px] leading-snug outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring";

const contains = (node: TreeNode, path: string): boolean => (node.kind === "page" ? node.path === path : node.path === path || node.children.some((child) => contains(child, path)));

function Node({ node, current, depth }: { node: TreeNode; current: string; depth: number }) {
  const [toggled, setToggled] = useState<boolean | null>(null);
  if (node.kind === "page") {
    const active = node.path === current;
    return (
      <li>
        <Link href={pageUrl(node.path)} aria-current={active ? "page" : undefined} className={cn(rowClass, "w-full", active ? "bg-brand/10 font-medium text-brand" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
          <NavIcon name={node.icon} className="size-3.5 shrink-0" /><span className="truncate">{node.title}</span>
        </Link>
      </li>
    );
  }
  const holdsCurrent = contains(node, current);
  const open = toggled ?? (holdsCurrent || (!node.collapsed && depth === 0));
  const active = node.indexPath !== null && node.indexPath === current;
  return (
    <li>
      <div className="flex items-center gap-0.5">
        {node.indexPath !== null ? (
          <Link href={pageUrl(node.path)} aria-current={active ? "page" : undefined} className={cn(rowClass, active ? "bg-brand/10 font-medium text-brand" : "font-medium text-foreground/90 hover:bg-muted")}>
            <NavIcon name={node.icon} className="size-3.5 shrink-0" /><span className="truncate">{node.title}</span>
          </Link>
        ) : (
          <button type="button" onClick={() => setToggled(!open)} className={cn(rowClass, "text-left font-medium text-foreground/90 hover:bg-muted")}>
            <NavIcon name={node.icon} className="size-3.5 shrink-0" /><span className="truncate">{node.title}</span>
          </button>
        )}
        <button type="button" aria-label={`${open ? "Collapse" : "Expand"} ${node.title}`} aria-expanded={open} onClick={() => setToggled(!open)} className="grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
          <ChevronRightIcon className={cn("size-3.5 transition-transform", open && "rotate-90")} aria-hidden />
        </button>
      </div>
      {open ? (
        <ul className="ml-3.5 mt-0.5 space-y-0.5 border-l pl-2">
          {node.children.map((child) => <Node key={child.path} node={child} current={current} depth={depth + 1} />)}
        </ul>
      ) : null}
    </li>
  );
}

/**
 * The navigation for the current section: its logo and name, a way back to all projects, and the page tree with
 * collapsible groups. The group that holds the current page is open.
 */
export function Sidebar({ tree, title, logo, href, back }: { tree: TreeNode[]; title: string; logo: string | null; href: string; back: { label: string; href: string } | null }) {
  const pathname = decodeURIComponent(usePathname() ?? "/");
  const current = pathname === "/" ? "" : pathname.replace(/^\/+|\/+$/g, "");
  return (
    <nav aria-label="Documentation" className="grid gap-4 text-sm">
      <div className="grid gap-2 px-1">
        {back ? <Link href={back.href} className="inline-flex w-fit items-center gap-1.5 rounded-md text-xs text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"><ArrowLeftIcon className="size-3" aria-hidden />{back.label}</Link> : null}
        <Link href={href} className="flex items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {logo
            // eslint-disable-next-line @next/next/no-img-element -- the logo is a file from the content repository
            ? <img src={logo} alt="" className="size-7 shrink-0 rounded-md object-contain" />
            : <Mark className="size-6 shrink-0" />}
          <span className="truncate text-[15px] font-semibold tracking-[-0.02em]">{title}</span>
        </Link>
      </div>
      <ul className="space-y-0.5">
        {tree.map((node) => <Node key={node.path} node={node} current={current} depth={0} />)}
      </ul>
    </nav>
  );
}
