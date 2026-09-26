export type LinkKind = "anchor" | "external" | "page" | "asset" | "broken" | "unsafe";

export interface LinkContext {
  /** Content-relative path of the file that holds the link. */
  fromFile: string;
  /** Page path for a content-relative Markdown file, or undefined. */
  pageForFile: (file: string) => string | undefined;
  hasAsset: (file: string) => boolean;
}

/** Joins a directory and a relative path with `.` and `..` resolved. Null when the result leaves the content root. */
export function joinContentPath(dir: string, relative: string): string | null {
  const stack = dir ? dir.split("/") : [];
  for (const part of relative.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") { if (!stack.length) return null; stack.pop(); continue; }
    stack.push(part);
  }
  return stack.join("/");
}

export const pageUrl = (path: string): string => (path ? `/${path.split("/").map(encodeURIComponent).join("/")}` : "/");
export const assetUrl = (file: string): string => `/assets/${file.split("/").map(encodeURIComponent).join("/")}`;

const SCHEME = /^([a-z][a-z0-9+.-]*):/i;

/**
 * Turns a link or image address from a Markdown file into the address the site serves. Relative addresses are read
 * from the file's own folder, like on GitHub. A link to another page becomes that page's URL, a link to an image or
 * file becomes its /assets URL, and nothing can point outside the content root.
 */
export function resolveHref(href: string, context: LinkContext): { href: string; kind: LinkKind } {
  const value = href.trim();
  if (!value) return { href: "#", kind: "broken" };
  if (value.startsWith("#")) return { href: value, kind: "anchor" };
  if (value.startsWith("//")) return { href: `https:${value}`, kind: "external" };
  const scheme = SCHEME.exec(value);
  if (scheme) {
    return /^(https?|mailto|tel)$/i.test(scheme[1] as string) ? { href: value, kind: "external" } : { href: "#", kind: "unsafe" };
  }

  const hashAt = value.indexOf("#");
  const beforeHash = hashAt === -1 ? value : value.slice(0, hashAt);
  const hash = hashAt === -1 ? "" : value.slice(hashAt);
  const queryAt = beforeHash.indexOf("?");
  const rawPath = queryAt === -1 ? beforeHash : beforeHash.slice(0, queryAt);
  const query = queryAt === -1 ? "" : beforeHash.slice(queryAt);

  let decoded: string;
  try { decoded = decodeURIComponent(rawPath); } catch { return { href: "#", kind: "broken" }; }
  if (decoded.includes("\0") || decoded.includes("\\")) return { href: "#", kind: "broken" };

  const dir = context.fromFile.includes("/") ? context.fromFile.slice(0, context.fromFile.lastIndexOf("/")) : "";
  const target = decoded === "" ? context.fromFile : joinContentPath(decoded.startsWith("/") ? "" : dir, decoded);
  if (target === null) return { href: "#", kind: "broken" };

  const candidates = [target, `${target}.md`, `${target}.mdx`, target ? `${target}/index.md` : "index.md", target ? `${target}/README.md` : "README.md", target ? `${target}/index.mdx` : "index.mdx"];
  for (const candidate of candidates) {
    const page = context.pageForFile(candidate);
    if (page !== undefined) return { href: `${pageUrl(page)}${query}${hash}`, kind: "page" };
  }
  if (target && context.hasAsset(target)) return { href: `${assetUrl(target)}${query}${hash}`, kind: "asset" };
  return { href: value, kind: "broken" };
}
