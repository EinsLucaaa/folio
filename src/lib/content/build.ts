import { lstat, readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

import { assetType, MAX_ASSET_BYTES } from "@/lib/content/assets";
import { parseFrontmatter, type Frontmatter } from "@/lib/content/frontmatter";
import { assetUrl, joinContentPath, pageUrl } from "@/lib/content/links";
import { chunkTree, processMarkdown } from "@/lib/content/markdown";
import { parseFolderMeta, parseSiteConfig, type FolderMeta } from "@/lib/content/meta";
import type { PageEntry, ProjectCard, SearchChunk, SearchIndex, Section, SiteConfig, Snapshot, Source, TreeNode } from "@/lib/content/types";
import { DEFAULT_ACCENT } from "@/lib/site";

const MAX_PAGES = 5000;
const MAX_PAGE_BYTES = 1024 * 1024;
const MAX_DEPTH = 12;
const MAX_SEARCH_TEXT = 30_000;
/** Top-level names the site itself uses, so a folder or page with such a name would never be reachable. */
export const RESERVED = new Set(["api", "admin", "setup", "assets", "licenses", "raw", "feed.xml", "sitemap.xml", "robots.txt", "llms.txt", "llms-full.txt", "search-index.json", "og", "_next"]);

const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

/** `getting-started` becomes `Getting started`. */
export function prettify(name: string): string {
  const text = name.replace(/\.(md|mdx)$/i, "").replace(/[-_]+/g, " ").trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : name;
}

/** A URL segment from a file or folder name. Names that are already safe stay as they are. */
export function slugSegment(name: string): string {
  const clean = name.replace(/\.(md|mdx)$/i, "");
  return /^[A-Za-z0-9._~-]+$/.test(clean) ? clean : clean.normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9._~]+/g, "-").replace(/^-+|-+$/g, "");
}

interface DirEntry { name: string; path: string; files: string[]; dirs: DirEntry[]; meta: FolderMeta }

interface Scan {
  root: DirEntry;
  markdown: string[];
  assets: Set<string>;
  folioJson: string | null;
  warnings: string[];
}

async function scan(root: string, warnings: string[]): Promise<Scan> {
  const markdown: string[] = [];
  const assets = new Set<string>();
  let folioJson: string | null = null;

  async function walk(dir: string, path: string, depth: number): Promise<DirEntry> {
    const entry: DirEntry = { name: path.split("/").pop() ?? "", path, files: [], dirs: [], meta: {} };
    let items;
    try { items = await readdir(dir, { withFileTypes: true }); } catch { return entry; }
    items.sort((a, b) => collator.compare(a.name, b.name));
    for (const item of items) {
      const rel = path ? `${path}/${item.name}` : item.name;
      if (item.isSymbolicLink()) continue;
      if (item.isDirectory()) {
        if (item.name.startsWith(".") || item.name === "node_modules" || depth >= MAX_DEPTH) continue;
        const child = await walk(join(dir, item.name), rel, depth + 1);
        // Asset folders stay reachable for images; folders that start with an underscore are not pages either.
        if (!item.name.startsWith("_")) entry.dirs.push(child);
        continue;
      }
      if (!item.isFile()) continue;
      if (item.name === "_meta.json") {
        const parsed = parseFolderMeta(await readFile(join(dir, item.name), "utf8").catch(() => "{}"));
        entry.meta = parsed.meta;
        if (parsed.error) warnings.push(`${rel}: ${parsed.error}`);
        continue;
      }
      if (path === "" && item.name === "folio.json") { folioJson = await readFile(join(dir, item.name), "utf8").catch(() => null); continue; }
      if (item.name.startsWith(".") || item.name.startsWith("_")) continue;
      const stat = await lstat(join(dir, item.name));
      if (/\.(md|mdx)$/i.test(item.name)) {
        if (stat.size > MAX_PAGE_BYTES) { warnings.push(`${rel}: skipped, larger than 1 MB.`); continue; }
        entry.files.push(item.name);
        markdown.push(rel);
      } else if (assetType(item.name) && stat.size <= MAX_ASSET_BYTES) {
        assets.add(rel);
      }
    }
    return entry;
  }

  return { root: await walk(root, "", 0), markdown, assets, folioJson, warnings };
}

interface Draft { page: PageEntry; name: string; dir: string; index: boolean }

export interface BuildInput {
  /** The content root on disk (the repository, or its subfolder). */
  root: string;
  id: string;
  source: Source;
  commit: string;
  commitMessage: string;
  commitDate: string | null;
  /** Repository-relative file path to the ISO date of the last commit that changed it. */
  dates: Map<string, string> | null;
  now?: Date;
}

/** Reads the content folder and builds everything the site serves: pages, tree, sections, search index. */
export async function buildSnapshot(input: BuildInput): Promise<Snapshot> {
  const warnings: string[] = [];
  const found = await scan(input.root, warnings);
  const { root, assets } = found;

  const media = (value: string | null | undefined, baseDir: string, where: string): string | null => {
    if (!value) return null;
    if (/^https:\/\//i.test(value)) return value;
    const target = joinContentPath(value.startsWith("/") ? "" : baseDir, value);
    if (target && assets.has(target)) return assetUrl(target);
    warnings.push(`${where}: image “${value}” was not found.`);
    return null;
  };

  const drafts: Draft[] = [];
  const files: Record<string, string> = {};

  const readPages = async (dir: DirEntry): Promise<void> => {
    const lower = dir.files.map((name) => name.toLowerCase());
    const hasIndex = lower.some((name) => /^index\.mdx?$/.test(name));
    for (const name of dir.files) {
      const rel = dir.path ? `${dir.path}/${name}` : name;
      const base = name.replace(/\.(md|mdx)$/i, "");
      const isIndex = /^index$/i.test(base) || (!hasIndex && /^readme$/i.test(base));
      // With an index page, a README.md is for people reading the repository on GitHub. It is not a page of the site.
      if (hasIndex && /^readme$/i.test(base)) continue;
      const segments = dir.path ? dir.path.split("/").map(slugSegment) : [];
      if (!isIndex) segments.push(slugSegment(base));
      const path = segments.join("/");
      if (segments.some((segment) => !segment)) { warnings.push(`${rel}: skipped, the name gives an empty address.`); continue; }
      if (RESERVED.has(segments[0] ?? "") && !(segments.length === 0)) { warnings.push(`${rel}: skipped, “${segments[0]}” is reserved by Folio.`); continue; }
      if (drafts.length >= MAX_PAGES) { warnings.push("Stopped at 5000 pages."); return; }
      if (drafts.some((draft) => draft.page.path === path)) { warnings.push(`${rel}: skipped, another file already uses the address /${path}.`); continue; }
      const raw = (await readFile(join(input.root, rel), "utf8")).replace(/\r\n/g, "\n");
      const fm = parseFrontmatter(raw);
      if (fm.error) warnings.push(`${rel}: frontmatter ignored (${fm.error})`);
      const heading = /^#[ \t]+(.+?)[ \t#]*$/m.exec(fm.body.split("\n").slice(0, 12).join("\n"))?.[1]?.replace(/[*_`]/g, "").trim();
      const title = fm.data.title ?? heading ?? (isIndex && dir.path ? (dir.meta.title ?? prettify(dir.name)) : isIndex ? "Home" : prettify(base));
      const data: Frontmatter = fm.data;
      const date = input.dates?.get(input.source.subfolder ? `${input.source.subfolder}/${rel}` : rel) ?? null;
      const text = fm.body.replace(/^\s*#[ \t].*$/m, "").trim();
      const description = data.description ?? firstParagraph(text);
      drafts.push({
        name: base, dir: dir.path, index: isIndex,
        page: {
          path, file: rel, title, description, order: data.order ?? null, icon: data.icon ?? null, hidden: data.hidden ?? false, redirect: data.redirect ?? null,
          layout: data.layout ?? null, logo: data.logo ?? null, banner: data.banner ?? null, accent: data.accent ?? null,
          updated: date, section: segments.length > 1 || (segments.length === 1 && dir.path) ? (segments[0] as string) : "", raw, bodyOffset: fm.bodyOffset, headings: [],
        },
      });
      files[rel] = path;
    }
    for (const child of dir.dirs) await readPages(child);
  };
  await readPages(root);

  const pages: Record<string, PageEntry> = Object.fromEntries(drafts.map((draft) => [draft.page.path, draft.page]));
  const pageForFile = (file: string) => files[file];
  const hasAsset = (file: string) => assets.has(file);

  // Process every page once: headings, search chunks and broken links.
  const chunks: SearchChunk[] = [];
  const searchPages: SearchIndex["pages"] = {};
  const site0 = parseSiteConfig(found.folioJson);
  if (site0.error) warnings.push(site0.error);
  const siteTitle = site0.site.title ?? pages[""]?.title ?? "Documentation";

  const sectionTitleOf = (slug: string): string => {
    if (!slug) return siteTitle;
    const dir = root.dirs.find((item) => slugSegment(item.name) === slug);
    const index = pages[slug];
    return dir?.meta.title ?? index?.title ?? prettify(slug);
  };

  for (const draft of drafts) {
    const page = draft.page;
    const processed = await processMarkdown(page.raw.slice(page.bodyOffset), { fromFile: page.file, pageForFile, hasAsset, title: page.title });
    page.headings = processed.headings.filter((heading) => heading.depth >= 2 && heading.depth <= 4);
    for (const href of processed.broken.slice(0, 5)) warnings.push(`${page.file}: the link “${href}” leads nowhere.`);
    if (page.hidden || page.redirect) continue;
    searchPages[page.path] = { t: page.title, s: sectionTitleOf(page.section), d: page.description ?? "" };
    let budget = MAX_SEARCH_TEXT;
    for (const chunk of chunkTree(processed.tree)) {
      if (!chunk.text && !chunk.heading) continue;
      if (budget <= 0) break;
      const text = chunk.text.slice(0, budget);
      budget -= text.length;
      chunks.push({ p: page.path, a: chunk.heading?.id ?? "", h: chunk.heading?.text ?? "", x: text });
    }
  }

  // Sections: one per top-level folder that has pages.
  const sections: Record<string, Section> = {};
  for (const dir of root.dirs) {
    const slug = slugSegment(dir.name);
    if (!drafts.some((draft) => draft.page.section === slug) || RESERVED.has(slug)) continue;
    const index = pages[slug];
    const meta = dir.meta;
    sections[slug] = {
      slug,
      title: meta.title ?? index?.title ?? prettify(dir.name),
      description: meta.description ?? index?.description ?? null,
      icon: meta.icon ?? index?.icon ?? null,
      logo: media(meta.logo ?? index?.logo, dir.path, `${dir.path}/_meta.json`),
      banner: media(meta.banner ?? index?.banner, dir.path, `${dir.path}/_meta.json`),
      accent: meta.accent ?? index?.accent ?? null,
      order: meta.order ?? index?.order ?? null,
      hidden: meta.hidden ?? index?.hidden ?? false,
    };
  }

  // The tree.
  const folders: Snapshot["folders"] = {};
  const buildNodes = (dir: DirEntry): { node: TreeNode; order: number | null; name: string }[] => {
    const out: { node: TreeNode; order: number | null; name: string }[] = [];
    for (const draft of drafts.filter((item) => item.dir === dir.path)) {
      if (draft.index || draft.page.hidden) continue;
      out.push({ node: { kind: "page", path: draft.page.path, title: dir.meta.titles?.[draft.name] ?? draft.page.title, icon: draft.page.icon }, order: draft.page.order, name: draft.name });
    }
    for (const child of dir.dirs) {
      const childNodes = buildNodes(child);
      const slugPath = child.path.split("/").map(slugSegment).join("/");
      const childIndex = pages[slugPath];
      if (childNodes.length === 0 && !childIndex) continue;
      if (child.meta.hidden || (childIndex?.hidden && child.meta.hidden !== false)) continue;
      const title = dir.meta.titles?.[child.name] ?? child.meta.title ?? childIndex?.title ?? prettify(child.name);
      folders[slugPath] = { title, indexPath: childIndex ? slugPath : null };
      out.push({
        node: { kind: "folder", path: slugPath, title, icon: child.meta.icon ?? childIndex?.icon ?? null, indexPath: childIndex ? slugPath : null, collapsed: child.meta.collapsed ?? false, children: childNodes.map((item) => item.node) },
        order: child.meta.order ?? childIndex?.order ?? null, name: child.name,
      });
    }
    const items = dir.meta.items ?? [];
    const position = (name: string) => { const at = items.findIndex((item) => item.replace(/\.(md|mdx)$/i, "") === name); return at === -1 ? Infinity : at; };
    return out.sort((a, b) => position(a.name) - position(b.name) || (a.order ?? Infinity) - (b.order ?? Infinity) || collator.compare(a.node.title, b.node.title));
  };
  const tree = buildNodes(root).map((item) => item.node);
  if (pages[""]) folders[""] = { title: siteTitle, indexPath: "" };

  const site = resolveSite(site0.site, { siteTitle, pages, sections, media, warnings, tree });
  return {
    id: input.id, source: input.source, commit: input.commit, commitMessage: input.commitMessage, commitDate: input.commitDate,
    syncedAt: (input.now ?? new Date()).toISOString(), site, sections, pages, tree, folders, files, assets: [...assets].sort(),
    search: { v: 1, pages: searchPages, chunks }, warnings: warnings.slice(0, 100),
  };
}

function firstParagraph(text: string): string | null {
  for (const block of text.split(/\n{2,}/)) {
    const line = block.trim();
    if (!line || /^(#|>|```|~~~|[-*+] |\d+\. |\||!\[|<|:::|\[!)/.test(line)) continue;
    const plain = line.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[*_`~]/g, "").replace(/\s+/g, " ").trim();
    if (plain.length < 20) continue;
    return plain.length > 200 ? `${plain.slice(0, 197).trimEnd()}…` : plain;
  }
  return null;
}

function resolveSite(raw: ReturnType<typeof parseSiteConfig>["site"], ctx: { siteTitle: string; pages: Record<string, PageEntry>; sections: Record<string, Section>; media: (value: string | null | undefined, baseDir: string, where: string) => string | null; warnings: string[]; tree: TreeNode[] }): SiteConfig {
  const { media, sections, pages } = ctx;
  const home = pages[""];
  const card = (section: Section): ProjectCard => ({ name: section.title, description: section.description, href: pageUrl(section.slug), logo: section.logo, accent: section.accent });
  const sorted = Object.values(sections).filter((section) => !section.hidden).sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity) || collator.compare(a.title, b.title));
  let projects: ProjectCard[] | null = null;
  if (raw.projects) {
    projects = raw.projects.flatMap((item): ProjectCard[] => {
      const section = item.section ? sections[item.section] : undefined;
      if (item.section && !section) { ctx.warnings.push(`folio.json: the project section “${item.section}” does not exist.`); return []; }
      const base = section ? card(section) : { name: "", description: null, href: "", logo: null, accent: null };
      const name = item.name ?? base.name;
      const href = item.href ?? base.href;
      if (!name || !href) { ctx.warnings.push("folio.json: a project needs a name and a link, or a section."); return []; }
      return [{ name, description: item.description ?? base.description, href, logo: item.logo ? media(item.logo, "", "folio.json") : base.logo, accent: item.accent ?? base.accent }];
    });
  } else if (home?.layout === "projects") {
    projects = sorted.map(card);
  }
  return {
    title: ctx.siteTitle,
    description: raw.description ?? home?.description ?? null,
    logo: media(raw.logo, "", "folio.json"),
    banner: media(raw.banner ?? home?.banner, "", "folio.json"),
    accent: raw.accent ?? home?.accent ?? DEFAULT_ACCENT,
    nav: raw.nav, footer: raw.footer, social: raw.social, projects,
    editUrl: raw.editUrl, securityContact: raw.securityContact,
  };
}
