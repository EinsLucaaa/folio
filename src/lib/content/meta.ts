import { z } from "zod";

import { safeColor } from "@/lib/themes";
import type { NavLink, ProjectCard, SiteConfig, SocialLink } from "@/lib/content/types";

const str = (max = 500) => z.string().trim().min(1).max(max).optional().catch(undefined);

/** `_meta.json` inside a folder. */
export interface FolderMeta {
  title?: string;
  description?: string;
  icon?: string;
  order?: number;
  hidden?: boolean;
  collapsed?: boolean;
  /** File and folder names (without `.md`) in the order they should appear. The rest follows by `order` and title. */
  items?: string[];
  /** Display titles for children by name, e.g. `{ "getting-started": "Get started" }`. */
  titles?: Record<string, string>;
  logo?: string;
  banner?: string;
  accent?: string;
}

const folderSchema = z.object({
  title: str(200), description: str(500), icon: str(60),
  order: z.number().finite().optional().catch(undefined),
  hidden: z.boolean().optional().catch(undefined),
  collapsed: z.boolean().optional().catch(undefined),
  items: z.array(z.string().min(1).max(200)).max(1000).optional().catch(undefined),
  titles: z.record(z.string(), z.string().max(200)).optional().catch(undefined),
  logo: str(), banner: str(),
  accent: z.string().transform((value) => safeColor(value) ?? undefined).optional().catch(undefined),
});

export function parseFolderMeta(json: string): { meta: FolderMeta; error: string | null } {
  try {
    const value: unknown = JSON.parse(json);
    if (!value || typeof value !== "object" || Array.isArray(value)) return { meta: {}, error: "Must be a JSON object." };
    const parsed = folderSchema.parse(value);
    return { meta: Object.fromEntries(Object.entries(parsed).filter(([, item]) => item !== undefined)) as FolderMeta, error: null };
  } catch (error) {
    return { meta: {}, error: error instanceof SyntaxError ? error.message : "Invalid value." };
  }
}

const link = z.object({ label: z.string().trim().min(1).max(100), href: z.string().trim().min(1).max(500) });
const social = z.object({ type: z.string().trim().min(1).max(30), href: z.string().trim().min(1).max(500) });
const project = z.object({
  section: str(200), name: str(200), description: str(500), href: str(), logo: str(),
  accent: z.string().transform((value) => safeColor(value) ?? undefined).optional().catch(undefined),
});

const siteSchema = z.object({
  title: str(120), description: str(500), logo: str(), banner: str(),
  accent: z.string().transform((value) => safeColor(value) ?? undefined).optional().catch(undefined),
  nav: z.array(link).max(20).optional().catch(undefined),
  footer: z.object({ text: str(500), links: z.array(link).max(20).optional().catch(undefined) }).optional().catch(undefined),
  social: z.array(social).max(12).optional().catch(undefined),
  projects: z.array(project).max(100).optional().catch(undefined),
  editUrl: str(),
  security: z.object({ contact: str() }).optional().catch(undefined),
});

export interface RawProject { section?: string; name?: string; description?: string; href?: string; logo?: string; accent?: string }
export interface RawSite extends Omit<SiteConfig, "projects" | "securityContact" | "title" | "nav" | "footer" | "social" | "logo" | "banner" | "description" | "accent"> {
  title: string | null; description: string | null; logo: string | null; banner: string | null; accent: string | null;
  nav: NavLink[]; footer: { text: string | null; links: NavLink[] }; social: SocialLink[]; projects: RawProject[] | null; securityContact: string | null;
}

/** folio.json before asset paths are resolved. */
export function parseSiteConfig(json: string | null): { site: RawSite; error: string | null } {
  const empty: RawSite = { title: null, description: null, logo: null, banner: null, accent: null, nav: [], footer: { text: null, links: [] }, social: [], projects: null, editUrl: null, securityContact: null };
  if (json === null) return { site: empty, error: null };
  try {
    const value: unknown = JSON.parse(json);
    if (!value || typeof value !== "object" || Array.isArray(value)) return { site: empty, error: "folio.json must be a JSON object." };
    const parsed = siteSchema.parse(value);
    return {
      error: null,
      site: {
        title: parsed.title ?? null, description: parsed.description ?? null, logo: parsed.logo ?? null, banner: parsed.banner ?? null, accent: parsed.accent ?? null,
        nav: parsed.nav ?? [], footer: { text: parsed.footer?.text ?? null, links: parsed.footer?.links ?? [] }, social: parsed.social ?? [],
        projects: parsed.projects ?? null, editUrl: parsed.editUrl ?? null, securityContact: parsed.security?.contact ?? null,
      },
    };
  } catch (error) {
    return { site: empty, error: `folio.json: ${error instanceof SyntaxError ? error.message : "invalid value."}` };
  }
}

export type { ProjectCard };
