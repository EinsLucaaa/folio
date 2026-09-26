import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { Markdown, processPage } from "@/components/prose/markdown";
import { SiteFrame } from "@/components/site/frame";
import { Banner, Breadcrumbs, ChildCards, PageMeta, Pager, ProjectGrid } from "@/components/site/page-parts";
import { Sidebar } from "@/components/site/sidebar";
import { Toc } from "@/components/site/toc";
import { Mark } from "@/components/brand";
import { breadcrumbs, editUrl, prevNext, sidebarTree } from "@/lib/content/navigation";
import { pageUrl, resolveHref } from "@/lib/content/links";
import type { PageEntry, Snapshot, TreeNode } from "@/lib/content/types";
import { requestOrigin } from "@/lib/origin";
import { loadSnapshot } from "@/lib/sync/store";

export const dynamic = "force-dynamic";

type Props = PageProps<"/[[...slug]]">;

const own = <T,>(record: Record<string, T>, key: string): T | undefined => (Object.hasOwn(record, key) ? record[key] : undefined);

async function pathOf(props: Props): Promise<string> {
  const { slug } = await props.params;
  try { return (slug ?? []).map(decodeURIComponent).join("/"); } catch { return "\0"; }
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const loaded = loadSnapshot();
  if (!loaded) return { robots: { index: false } };
  const path = await pathOf(props);
  const page = own(loaded.snapshot.pages, path);
  if (!page) return { robots: { index: false } };
  const origin = await requestOrigin();
  const canonical = `${origin}${pageUrl(path)}`;
  return {
    ...(path ? { title: page.title } : { title: { absolute: page.layout === "projects" ? loaded.snapshot.site.title : `${page.title} | ${loaded.snapshot.site.title}` } }),
    description: page.description ?? loaded.snapshot.site.description ?? undefined,
    alternates: { canonical, types: { "text/markdown": `${origin}${path ? `/${path}.md` : "/index.md"}` } },
    openGraph: { type: "article", url: canonical, title: page.title, description: page.description ?? undefined, images: [{ url: `${origin}/og${path ? `/${path.split("/").map(encodeURIComponent).join("/")}` : ""}`, width: 1200, height: 630 }], ...(page.updated ? { modifiedTime: page.updated } : {}) },
    twitter: { card: "summary_large_image" },
    ...(page.hidden ? { robots: { index: false, follow: true } } : {}),
  };
}

function childrenOf(snapshot: Snapshot, path: string): TreeNode[] {
  const find = (nodes: TreeNode[]): TreeNode[] | null => {
    for (const node of nodes) {
      if (node.kind !== "folder") continue;
      if (node.path === path) return node.children;
      const inner = find(node.children);
      if (inner) return inner;
    }
    return null;
  };
  return find(snapshot.tree) ?? [];
}

function EmptyState() {
  return (
    <section className="grid min-h-[60dvh] place-items-center p-6">
      <div className="max-w-md text-center">
        <Mark className="mx-auto size-8" />
        <h1 className="mt-5 text-2xl font-semibold tracking-tight">Waiting for the first sync.</h1>
        <p className="mt-3 text-[15px] leading-7 text-muted-foreground">Folio is set up but has not fetched the content repository yet. This page fills in as soon as the first sync succeeds. An administrator can see the status and any error in the admin area.</p>
      </div>
    </section>
  );
}

export default async function DocPage(props: Props) {
  const loaded = loadSnapshot();
  if (!loaded) return <SiteFrame snapshot={null}><EmptyState /></SiteFrame>;
  const { snapshot } = loaded;
  const path = await pathOf(props);
  const page = own(snapshot.pages, path);

  if (page?.redirect) {
    const target = page.redirect;
    if (/^https:\/\//i.test(target)) redirect(target);
    const resolved = resolveHref(target, { fromFile: page.file, pageForFile: (file) => snapshot.files[file], hasAsset: () => false });
    redirect(resolved.kind === "page" || resolved.kind === "external" ? resolved.href : target.startsWith("/") && !target.startsWith("//") ? target : "/");
  }

  const folder = own(snapshot.folders, path);
  if (!page && !(folder && folder.indexPath === null)) notFound();

  const sectionSlug = path.split("/")[0] ?? "";
  const section = own(snapshot.sections, sectionSlug);
  const inSection = Boolean(section) && path !== "";
  const accent = section?.accent ?? snapshot.site.accent;

  // Folders without a page of their own list their children.
  if (!page) {
    const items = childrenOf(snapshot, path).map((node) => ({ href: pageUrl(node.path), title: node.title, description: snapshot.pages[node.path]?.description ?? null, icon: node.icon }));
    const tree = sidebarTree(snapshot, section ? sectionSlug : "");
    const sidebar = <Sidebar tree={tree} title={section?.title ?? snapshot.site.title} logo={section?.logo ?? snapshot.site.logo} href={section ? pageUrl(sectionSlug) : "/"} back={section ? { label: snapshot.site.title, href: "/" } : null} />;
    return (
      <SiteFrame snapshot={snapshot} accent={accent} sidebar={sidebar}>
        <DocLayout sidebar={sidebar}>
          <Breadcrumbs crumbs={breadcrumbs(snapshot, path, snapshot.site.title)} />
          <h1 className="text-3xl font-semibold tracking-tight">{folder?.title}</h1>
          <ChildCards items={items} />
        </DocLayout>
      </SiteFrame>
    );
  }

  if (path === "") return <Home snapshot={snapshot} page={page} />;

  const { headings } = await processPage(snapshot, page);
  const toc = headings.filter((heading) => heading.depth >= 2 && heading.depth <= 4);
  const tree = sidebarTree(snapshot, inSection ? sectionSlug : "");
  const sidebar = (
    <Sidebar tree={tree} title={inSection ? (section?.title ?? "") : snapshot.site.title} logo={inSection ? (section?.logo ?? null) : snapshot.site.logo} href={inSection ? pageUrl(sectionSlug) : "/"} back={inSection ? { label: snapshot.site.title, href: "/" } : null} />
  );
  const { prev, next } = prevNext(snapshot, page);
  const isSectionHome = section !== undefined && path === sectionSlug;

  return (
    <SiteFrame snapshot={snapshot} accent={accent} sidebar={sidebar}>
      <DocLayout sidebar={sidebar} toc={toc.length > 0 ? <Toc headings={toc} /> : null}>
        <Breadcrumbs crumbs={breadcrumbs(snapshot, path, snapshot.site.title)} />
        {isSectionHome && section?.banner ? <Banner src={section.banner} /> : null}
        <header className="mb-6">
          <h1 className="text-[2rem] font-semibold leading-tight tracking-[-0.03em]">{page.title}</h1>
          {page.description ? <p className="mt-3 text-[1.05rem] leading-relaxed text-muted-foreground">{page.description}</p> : null}
        </header>
        {toc.length > 0 ? (
          <details className="no-print mb-6 rounded-xl border px-4 py-2.5 xl:hidden">
            <summary className="cursor-pointer text-sm font-medium">On this page</summary>
            <div className="pb-2 pt-3"><Toc headings={toc} /></div>
          </details>
        ) : null}
        <Markdown snapshot={snapshot} page={page} />
        <PageMeta updated={page.updated} edit={editUrl(snapshot, page.file)} />
        <Pager prev={prev} next={next} />
      </DocLayout>
    </SiteFrame>
  );
}

function DocLayout({ sidebar, toc, children }: { sidebar: React.ReactNode; toc?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-[90rem] px-4 sm:px-6">
      <aside className="no-print hidden w-64 shrink-0 lg:block">
        <div className="sticky top-14 max-h-[calc(100dvh-3.5rem)] overflow-y-auto py-8 pr-4">{sidebar}</div>
      </aside>
      <div className="min-w-0 flex-1 py-8 lg:pl-10 xl:flex xl:gap-12">
        <article className="min-w-0 max-w-3xl flex-1">{children}</article>
        {toc ? <aside className="no-print hidden w-56 shrink-0 xl:block"><div className="sticky top-14 max-h-[calc(100dvh-3.5rem)] overflow-y-auto py-8">{toc}</div></aside> : null}
      </div>
    </div>
  );
}

function Home({ snapshot, page }: { snapshot: Snapshot; page: PageEntry }) {
  const { site } = snapshot;
  const projects = site.projects;
  const hasBody = page.raw.slice(page.bodyOffset).replace(/^\s*#[^\n]*\n?/, "").trim().length > 0;
  const rest = Object.values(snapshot.pages).filter((entry) => entry.path && !entry.section && !entry.hidden && !entry.redirect);
  return (
    <SiteFrame snapshot={snapshot} accent={site.accent}>
      <main className="mx-auto w-full max-w-5xl px-4 py-12 sm:px-6 sm:py-16">
        {site.banner ? <Banner src={site.banner} /> : null}
        <header className="mb-10 max-w-2xl">
          <h1 className="text-4xl font-semibold leading-[1.1] tracking-[-0.035em] sm:text-5xl">{page.layout === "projects" ? site.title : page.title}</h1>
          {(page.description ?? site.description) ? <p className="mt-4 text-lg leading-relaxed text-muted-foreground">{page.description ?? site.description}</p> : null}
        </header>
        {projects && projects.length > 0 ? <ProjectGrid projects={projects} /> : null}
        {hasBody ? <div className={projects?.length ? "mt-14 max-w-3xl" : "max-w-3xl"}><Markdown snapshot={snapshot} page={page} /></div> : null}
        {!projects?.length && rest.length > 0 ? <ChildCards items={rest.map((entry) => ({ href: pageUrl(entry.path), title: entry.title, description: entry.description, icon: entry.icon }))} /> : null}
        <PageMeta updated={null} edit={editUrl(snapshot, page.file)} />
      </main>
    </SiteFrame>
  );
}
