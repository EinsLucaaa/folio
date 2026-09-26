import { readFile } from "node:fs/promises";

import { ImageResponse } from "next/og";

import { resolveAssetPath } from "@/lib/content/assets";
import { DEFAULT_ACCENT, SITE } from "@/lib/site";
import { loadSnapshot } from "@/lib/sync/store";
import { safeColor } from "@/lib/themes";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const size = { width: 1200, height: 630 };

/** The logo file as a data URI, so the image renderer needs no network. Only local files, never a remote address. */
async function logoData(root: string, logo: string | null): Promise<string | null> {
  if (!logo?.startsWith("/assets/")) return null;
  const found = await resolveAssetPath(root, logo.slice("/assets/".length).split("/"));
  if (!found || !/^image\/(svg\+xml|png|jpeg|webp)$/.test(found.type) || found.size > 512 * 1024) return null;
  return `data:${found.type};base64,${(await readFile(found.file)).toString("base64")}`;
}

/** The preview image of a page: its title and section over the site logo, in the accent colour. Used for `og:image`. */
export async function GET(_request: Request, { params }: { params: Promise<{ slug?: string[] }> }) {
  const loaded = loadSnapshot();
  const { slug } = await params;
  let path = "";
  try { path = (slug ?? []).map(decodeURIComponent).join("/"); } catch { path = ""; }
  const snapshot = loaded?.snapshot;
  const page = snapshot && Object.hasOwn(snapshot.pages, path) ? snapshot.pages[path] : undefined;
  const section = snapshot && page?.section && Object.hasOwn(snapshot.sections, page.section) ? snapshot.sections[page.section] : undefined;
  const accent = safeColor(section?.accent) ?? safeColor(snapshot?.site.accent) ?? DEFAULT_ACCENT;
  const siteTitle = snapshot?.site.title ?? SITE.name;
  const title = (path === "" && snapshot?.site ? snapshot.site.title : page?.title) ?? siteTitle;
  const description = (path === "" ? snapshot?.site.description : page?.description) ?? "";
  const logo = loaded ? await logoData(loaded.contentRoot, section?.logo ?? snapshot?.site.logo ?? null) : null;
  const eyebrow = section && path !== section.slug ? section.title : path === "" ? "" : "Documentation";

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#0b0b0c", color: "#f4f4f5", padding: 72, position: "relative" }}>
        <div style={{ position: "absolute", right: 72, top: 72, display: "flex", flexDirection: "column", gap: 16, opacity: 0.9 }}>
          {[300, 220, 260, 180, 120].map((width, index) => <div key={index} style={{ width, height: 10, borderRadius: 5, background: index === 3 ? accent : "#ffffff", opacity: index === 3 ? 0.9 : 0.14, marginLeft: index % 2 ? 28 : 0 }} />)}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          {logo
            ? <img src={logo} alt="" width={52} height={52} style={{ objectFit: "contain" }} />
            : <svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke={accent} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"><rect x="7" y="3" width="13" height="16" rx="2.5" /><path d="M4 7.5V19a2 2 0 0 0 2 2h10" opacity=".55" /><path d="M11 8.5h5M11 12.5h5" /></svg>}
          <div style={{ fontSize: 34, fontWeight: 700, letterSpacing: -1 }}>{siteTitle}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 22, maxWidth: 940 }}>
          {eyebrow ? <div style={{ fontSize: 28, color: accent, fontWeight: 600 }}>{eyebrow}</div> : null}
          <div style={{ fontSize: title.length > 40 ? 64 : 84, fontWeight: 700, letterSpacing: -3, lineHeight: 1.05, display: "flex" }}>{title.length > 90 ? `${title.slice(0, 87)}…` : title}</div>
          {description ? <div style={{ fontSize: 30, color: "#a1a1aa", lineHeight: 1.35, display: "flex" }}>{description.length > 150 ? `${description.slice(0, 147)}…` : description}</div> : null}
        </div>
        <div style={{ display: "flex", height: 4, width: 120, background: accent, borderRadius: 2 }} />
      </div>
    ),
    { ...size, headers: { "Cache-Control": "public, max-age=300" } },
  );
}
