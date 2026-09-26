"use client";

import { useMemo, useState } from "react";
import { ChevronRightIcon, SearchIcon } from "lucide-react";

import { cn } from "@/lib/utils";

interface Pkg { name: string; version: string; license: string; author: string | null; url: string | null }
interface Group extends Pkg { deps: Pkg[] }

function Row({ pkg, nested = false }: { pkg: Pkg; nested?: boolean }) {
  return (
    <div className={cn("flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-4 py-2 text-sm", nested && "py-1.5 pl-10")}>
      {pkg.url ? <a href={pkg.url} target="_blank" rel="noreferrer" className={cn("underline-offset-4 hover:underline", !nested && "font-medium")}>{pkg.name}</a> : <span className={cn(!nested && "font-medium")}>{pkg.name}</span>}
      <span className="font-mono text-xs text-muted-foreground">{pkg.version}</span>
      {pkg.author ? <span className="text-xs text-muted-foreground">by {pkg.author}</span> : null}
      <span className="ml-auto rounded bg-muted px-1.5 py-0.5 font-mono text-[11px]">{pkg.license}</span>
    </div>
  );
}

export function LicenseList({ groups }: { groups: Group[] }) {
  const [query, setQuery] = useState("");
  const [license, setLicense] = useState<string | null>(null);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const group of groups) for (const pkg of [group, ...group.deps]) map.set(pkg.license, (map.get(pkg.license) ?? 0) + 1);
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [groups]);

  // A group stays when it or one of its packages matches; inside it only the matching packages remain.
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const match = (pkg: Pkg) => (!license || pkg.license === license) && (!q || `${pkg.name} ${pkg.author ?? ""} ${pkg.license}`.toLowerCase().includes(q));
    const filtering = Boolean(q || license);
    return groups.flatMap((group) => {
      const deps = group.deps.filter(match);
      return !filtering || match(group) || deps.length ? [{ group, deps: filtering ? deps : group.deps, open: filtering && deps.length > 0 }] : [];
    });
  }, [groups, query, license]);

  return (
    <div className="mt-8 grid gap-4">
      <label className="relative block">
        <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search packages or authors…" aria-label="Search packages" className="h-10 w-full rounded-lg border bg-background pl-9 pr-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
      </label>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by license">
        {counts.map(([name, count]) => (
          <button key={name} type="button" onClick={() => setLicense(license === name ? null : name)} aria-pressed={license === name} className={cn("rounded-full border px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground", license === name && "bg-muted font-medium text-foreground")}>
            {name} <span className="tabular-nums opacity-60">{count}</span>
          </button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground" aria-live="polite">{shown.length} of {groups.length} direct dependencies</p>
      <div className="divide-y rounded-lg border">
        {shown.map(({ group, deps, open }) => (
          <details key={group.name} open={open} className="group">
            <summary className="flex cursor-pointer list-none items-center [&::-webkit-details-marker]:hidden">
              <ChevronRightIcon className={cn("ml-3 size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90", deps.length === 0 && "invisible")} aria-hidden />
              <div className="min-w-0 flex-1"><Row pkg={group} /></div>
              {deps.length ? <span className="mr-4 shrink-0 text-xs tabular-nums text-muted-foreground">{deps.length}</span> : null}
            </summary>
            <div className="divide-y divide-border/50 border-t bg-muted/20">{deps.map((pkg) => <Row key={`${pkg.name}@${pkg.version}`} pkg={pkg} nested />)}</div>
          </details>
        ))}
      </div>
    </div>
  );
}
