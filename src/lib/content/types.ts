export interface NavLink { label: string; href: string }
export interface SocialLink { type: string; href: string }

/** folio.json, validated. Every field is optional. */
export interface SiteConfig {
  title: string;
  description: string | null;
  logo: string | null;
  banner: string | null;
  accent: string | null;
  nav: NavLink[];
  footer: { text: string | null; links: NavLink[] };
  social: SocialLink[];
  /** Project cards for the landing page. Null when folio.json has no `projects` list. */
  projects: ProjectCard[] | null;
  /** A template like `https://github.com/o/r/edit/main/{path}`. Overrides the address derived from the repo URL. */
  editUrl: string | null;
  securityContact: string | null;
}

export interface ProjectCard { name: string; description: string | null; href: string; logo: string | null; accent: string | null }

/** A top-level folder: a project or a chapter with its own look. */
export interface Section {
  slug: string;
  title: string;
  description: string | null;
  icon: string | null;
  logo: string | null;
  banner: string | null;
  accent: string | null;
  order: number | null;
  hidden: boolean;
}

export interface Heading { depth: number; text: string; id: string }

export interface PageEntry {
  /** URL path without a leading slash. Empty for the root page. */
  path: string;
  /** Path of the file relative to the content root. */
  file: string;
  title: string;
  description: string | null;
  order: number | null;
  icon: string | null;
  hidden: boolean;
  redirect: string | null;
  layout: string | null;
  logo: string | null;
  banner: string | null;
  accent: string | null;
  /** ISO date of the last commit that touched the file, or null when the history does not reach it. */
  updated: string | null;
  /** Slug of the top-level folder, or "" for pages in the root. */
  section: string;
  /** The whole file as written, for the `.md` route and llms-full.txt. */
  raw: string;
  /** Where the Markdown starts in `raw`, after the frontmatter. */
  bodyOffset: number;
  headings: Heading[];
}

export type TreeNode =
  | { kind: "page"; path: string; title: string; icon: string | null }
  | { kind: "folder"; path: string; title: string; icon: string | null; indexPath: string | null; collapsed: boolean; children: TreeNode[] };

export interface SearchChunk {
  /** Page path. */
  p: string;
  /** Heading id inside the page, or empty for the intro. */
  a: string;
  /** Heading text, or empty. */
  h: string;
  /** Plain text of the chunk. */
  x: string;
}

export interface SearchIndex { v: 1; pages: Record<string, { t: string; s: string; d: string }>; chunks: SearchChunk[] }

export interface Source { url: string; branch: string; subfolder: string }

export interface Snapshot {
  id: string;
  source: Source;
  commit: string;
  commitMessage: string;
  commitDate: string | null;
  syncedAt: string;
  site: SiteConfig;
  sections: Record<string, Section>;
  pages: Record<string, PageEntry>;
  tree: TreeNode[];
  /** Folder path to its display title and its index page, for breadcrumbs. */
  folders: Record<string, { title: string; indexPath: string | null }>;
  /** Content-relative file path (`.md`/`.mdx`) to page path. */
  files: Record<string, string>;
  /** Content-relative paths of files that may be served through /assets. */
  assets: string[];
  search: SearchIndex;
  warnings: string[];
}
