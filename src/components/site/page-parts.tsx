import { ArrowLeftIcon, ArrowRightIcon, ChevronRightIcon, PencilIcon } from "lucide-react";
import Link from "next/link";

import { Mark } from "@/components/brand";
import { NavIcon } from "@/lib/icons";
import { pageUrl } from "@/lib/content/links";
import type { Crumb, NavPage } from "@/lib/content/navigation";
import type { ProjectCard } from "@/lib/content/types";
import { safeColor } from "@/lib/themes";
import type { CSSProperties } from "react";

export function Breadcrumbs({ crumbs }: { crumbs: Crumb[] }) {
  if (crumbs.length < 2) return null;
  return (
    <nav aria-label="Breadcrumb" data-breadcrumbs className="mb-5">
      <ol className="flex flex-wrap items-center gap-1 text-[13px] text-muted-foreground">
        {crumbs.map((crumb, index) => (
          <li key={`${crumb.label}-${index}`} className="flex items-center gap-1">
            {index > 0 ? <ChevronRightIcon className="size-3 opacity-60" aria-hidden /> : null}
            {crumb.href ? <Link href={crumb.href} className="rounded transition-colors hover:text-foreground">{crumb.label}</Link> : <span aria-current={index === crumbs.length - 1 ? "page" : undefined} className={index === crumbs.length - 1 ? "text-foreground" : undefined}>{crumb.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

const dateFormat = new Intl.DateTimeFormat("en", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });

export function PageMeta({ updated, edit }: { updated: string | null; edit: string | null }) {
  if (!updated && !edit) return null;
  return (
    <div className="no-print mt-12 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t pt-4 text-[13px] text-muted-foreground">
      {edit ? <a href={edit} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 transition-colors hover:text-foreground"><PencilIcon className="size-3.5" aria-hidden />Edit this page</a> : <span />}
      {updated ? <p>Last updated <time dateTime={updated}>{dateFormat.format(new Date(updated))}</time></p> : null}
    </div>
  );
}

export function Pager({ prev, next }: { prev: NavPage | null; next: NavPage | null }) {
  if (!prev && !next) return null;
  return (
    <nav aria-label="Previous and next page" data-pager className="mt-8 grid gap-3 sm:grid-cols-2">
      {prev ? (
        <Link href={pageUrl(prev.path)} rel="prev" className="group rounded-xl border p-4 transition-colors hover:border-foreground/25 hover:bg-surface">
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground"><ArrowLeftIcon className="size-3" aria-hidden />Previous</span>
          <span className="mt-1 block font-medium">{prev.title}</span>
        </Link>
      ) : <span />}
      {next ? (
        <Link href={pageUrl(next.path)} rel="next" className="group rounded-xl border p-4 text-right transition-colors hover:border-foreground/25 hover:bg-surface sm:col-start-2">
          <span className="flex items-center justify-end gap-1.5 text-xs text-muted-foreground">Next<ArrowRightIcon className="size-3" aria-hidden /></span>
          <span className="mt-1 block font-medium">{next.title}</span>
        </Link>
      ) : null}
    </nav>
  );
}

/** One card per project: logo, name, one line, link. The card takes the project's accent for its hover state. */
export function ProjectGrid({ projects }: { projects: ProjectCard[] }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {projects.map((project) => {
        const outside = /^https?:/i.test(project.href);
        const style = { "--card-accent": safeColor(project.accent) ?? "var(--brand)" } as CSSProperties;
        return (
          <li key={`${project.href}-${project.name}`}>
            <Link href={project.href} {...(outside ? { target: "_blank", rel: "noopener noreferrer" } : {})} style={style} className="surface-card group flex h-full flex-col gap-4 p-5 outline-none transition-colors hover:border-[color-mix(in_oklab,var(--card-accent)_55%,var(--border))] focus-visible:ring-2 focus-visible:ring-ring">
              {project.logo
                // eslint-disable-next-line @next/next/no-img-element -- the logo is a file from the content repository
                ? <img src={project.logo} alt="" className="size-10 rounded-lg object-contain" />
                : <span className="grid size-10 place-items-center rounded-lg border bg-background"><Mark className="size-5" color="var(--card-accent)" /></span>}
              <div className="min-w-0 flex-1">
                <h3 className="flex items-center gap-1.5 text-base font-semibold tracking-[-0.01em]">{project.name}<ArrowRightIcon className="size-3.5 -translate-x-1 text-muted-foreground opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100" aria-hidden /></h3>
                {project.description ? <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{project.description}</p> : null}
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** The banner of a section or the site, above its title. */
export function Banner({ src }: { src: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- the banner is a file from the content repository
    <img src={src} alt="" className="mb-8 aspect-[1280/360] w-full rounded-2xl border bg-black object-cover" />
  );
}

/** A list of cards for a folder that has no page of its own, or for the pages under a section landing page. */
export function ChildCards({ items }: { items: { href: string; title: string; description: string | null; icon: string | null }[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="mt-8 grid gap-3 sm:grid-cols-2">
      {items.map((item) => (
        <li key={item.href}>
          <Link href={item.href} className="surface-card flex h-full flex-col gap-1 p-4 transition-colors hover:border-foreground/25">
            <span className="flex items-center gap-2 font-medium"><NavIcon name={item.icon} className="size-4 text-brand" />{item.title}</span>
            {item.description ? <span className="text-sm leading-relaxed text-muted-foreground">{item.description}</span> : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}
