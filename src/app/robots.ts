import type { MetadataRoute } from "next";

import { requestOrigin } from "@/lib/origin";

export const dynamic = "force-dynamic";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const origin = await requestOrigin();
  return { rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/api/", "/setup"] }], sitemap: `${origin}/sitemap.xml`, host: origin };
}
