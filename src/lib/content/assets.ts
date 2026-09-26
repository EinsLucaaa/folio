import { lstat, realpath } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";

/** Files the /assets route may serve. Everything else is refused, even when it exists in the repository. */
export const ASSET_TYPES: Record<string, string> = {
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".avif": "image/avif",
  ".svg": "image/svg+xml", ".ico": "image/x-icon", ".pdf": "application/pdf", ".mp4": "video/mp4", ".webm": "video/webm",
  ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wav": "audio/wav",
};

export const MAX_ASSET_BYTES = 50 * 1024 * 1024;

export const assetType = (file: string): string | null => ASSET_TYPES[extname(file).toLowerCase()] ?? null;

/**
 * Turns the path from an /assets URL into a file inside `root`, or null. It refuses `..`, absolute paths, backslashes,
 * null bytes, dotfiles and names that start with an underscore, symbolic links and anything whose real location leaves the root.
 */
export async function resolveAssetPath(root: string, segments: string[]): Promise<{ file: string; type: string; size: number; mtimeMs: number } | null> {
  if (segments.length === 0 || segments.length > 20) return null;
  const parts: string[] = [];
  for (const raw of segments) {
    let part: string;
    try { part = decodeURIComponent(raw); } catch { return null; }
    if (!part || part === "." || part === ".." || part.includes("/") || part.includes("\\") || part.includes("\0") || part.startsWith(".") || part.startsWith("_")) return null;
    parts.push(part);
  }
  const relative = parts.join("/");
  const type = assetType(relative);
  if (!type) return null;
  const base = resolve(root);
  const file = resolve(base, relative);
  if (!file.startsWith(base + sep)) return null;
  try {
    const stat = await lstat(file);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > MAX_ASSET_BYTES) return null;
    const real = await realpath(file);
    const realBase = await realpath(base);
    if (!real.startsWith(realBase + sep)) return null;
    return { file: real, type, size: stat.size, mtimeMs: stat.mtimeMs };
  } catch {
    return null;
  }
}

/** Headers for a served file. SVG and other active formats get a CSP sandbox so a script inside them never runs. */
export function assetHeaders(type: string, size: number, etag: string): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": type,
    "Content-Length": String(size),
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "public, max-age=300, must-revalidate",
    ETag: etag,
    "Accept-Ranges": "bytes",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Content-Disposition": "inline",
  };
  if (type === "image/svg+xml") {
    headers["Content-Security-Policy"] = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox";
  }
  return headers;
}
