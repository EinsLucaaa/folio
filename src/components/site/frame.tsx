import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

import { Mark } from "@/components/brand";
import { MobileNav } from "@/components/site/mobile-nav";
import { SearchButton } from "@/components/site/search-button";
import { SearchProvider, type QuickLink } from "@/components/site/search";
import { SocialIcon } from "@/components/site/social-icon";
import { ThemeToggle } from "@/components/theme-toggle";
import { pageUrl } from "@/lib/content/links";
import type { Snapshot } from "@/lib/content/types";
import { DEFAULT_ACCENT, SITE } from "@/lib/site";
import { safeColor } from "@/lib/themes";

function quickLinks(snapshot: Snapshot): QuickLink[] {
  const sections = Object.values(snapshot.sections).filter((section) => !section.hidden).sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity) || a.title.localeCompare(b.title));
  const top = Object.values(snapshot.pages).filter((page) => !page.section && page.path && !page.hidden && !page.redirect).slice(0, 8);
  return [
    { label: snapshot.site.title, href: "/", group: "Go to" },
    ...sections.map((section) => ({ label: section.title, href: pageUrl(section.slug), group: "Projects" })),
    ...top.map((page) => ({ label: page.title, href: pageUrl(page.path), group: "Pages" })),
  ];
}

function Logo({ src, title, className }: { src: string | null; title: string; className?: string }) {
  return (
    <>
      {src
        // eslint-disable-next-line @next/next/no-img-element -- the logo is a file from the content repository
        ? <img src={src} alt="" className={className ?? "size-6 rounded-md object-contain"} />
        : <Mark className="size-[22px]" />}
      <span className="text-[15px] font-semibold tracking-[-0.02em]">{title}</span>
    </>
  );
}

/**
 * The chrome around every content page: header with search and theme toggle, the accent colour for this page, and the
 * footer. `sidebar` is what the drawer shows on small screens.
 */
export function SiteFrame({ snapshot, accent, sidebar, children }: { snapshot: Snapshot | null; accent?: string | null; sidebar?: ReactNode; children: ReactNode }) {
  const site = snapshot?.site;
  const color = safeColor(accent) ?? safeColor(site?.accent) ?? DEFAULT_ACCENT;
  const title = site?.title ?? SITE.name;
  return (
    <div className="accent-scope flex min-h-dvh flex-col" style={{ "--site-accent": color } as CSSProperties}>
      <SearchProvider snapshotId={snapshot?.id ?? null} links={snapshot ? quickLinks(snapshot) : []}>
        <header data-site-header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
          <div className="mx-auto flex h-14 w-full max-w-[90rem] items-center gap-2 px-4 sm:px-6">
            {sidebar ? <MobileNav>{sidebar}</MobileNav> : null}
            <Link href="/" className="flex shrink-0 items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={`${title}, home`}>
              <Logo src={site?.logo ?? null} title={title} />
            </Link>
            <nav aria-label="Main" className="ml-4 hidden items-center gap-1 md:flex">
              {(site?.nav ?? []).map((link) => {
                const outside = /^https?:/i.test(link.href);
                return <Link key={`${link.href}-${link.label}`} href={link.href} {...(outside ? { target: "_blank", rel: "noopener noreferrer" } : {})} className="rounded-md px-2.5 py-1.5 text-[13.5px] text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">{link.label}</Link>;
              })}
            </nav>
            <div className="ml-auto flex items-center gap-1">
              {snapshot ? <SearchButton /> : null}
              {(site?.social ?? []).slice(0, 4).map((link) => (
                <a key={link.href} href={link.href} target="_blank" rel="noopener noreferrer" aria-label={link.type} className="hidden size-8 place-items-center rounded-lg text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring sm:grid"><SocialIcon type={link.type} /></a>
              ))}
              <ThemeToggle />
            </div>
          </div>
        </header>
        <div className="flex-1">{children}</div>
        <footer data-site-footer className="mt-16 border-t">
          <div className="mx-auto flex w-full max-w-[90rem] flex-wrap items-center gap-x-6 gap-y-2 px-4 py-6 text-[13px] text-muted-foreground sm:px-6">
            {site?.footer.text ? <p>{site.footer.text}</p> : null}
            {(site?.footer.links ?? []).map((link) => <Link key={`${link.href}-${link.label}`} href={link.href} className="transition-colors hover:text-foreground">{link.label}</Link>)}
            <p className="ml-auto flex items-center gap-3">
              <Link href="/licenses" className="transition-colors hover:text-foreground">Licenses</Link>
              <a href={SITE.repo} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 transition-colors hover:text-foreground"><Mark className="size-3.5" color="currentColor" />Built with Folio</a>
            </p>
          </div>
        </footer>
      </SearchProvider>
    </div>
  );
}
