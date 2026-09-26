import type { MetadataRoute } from "next";

import { pageUrl } from "@/lib/content/links";
import { requestOrigin } from "@/lib/origin";
import { loadSnapshot } from "@/lib/sync/store";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = await requestOrigin();
  const snapshot = loadSnapshot()?.snapshot;
  if (!snapshot) return [{ url: origin }];
  const pages = Object.values(snapshot.pages).filter((page) => !page.hidden && !page.redirect);
  return pages.map((page) => ({ url: `${origin}${pageUrl(page.path)}`, ...(page.updated ? { lastModified: page.updated } : {}), priority: page.path === "" ? 1 : page.path === page.section ? 0.8 : 0.6 }));
}
