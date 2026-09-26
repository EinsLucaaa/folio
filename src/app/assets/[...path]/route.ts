import { createReadStream } from "node:fs";
import { Readable } from "node:stream";

import { assetHeaders, resolveAssetPath } from "@/lib/content/assets";
import { loadSnapshot } from "@/lib/sync/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NOT_FOUND = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });

/**
 * Images and files from the content repository. The path is checked against the content root (no `..`, no symbolic
 * links, no dotfiles), only known file types are served, and SVG carries a CSP sandbox so scripts in it never run.
 */
export async function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const loaded = loadSnapshot();
  if (!loaded) return NOT_FOUND();
  const { path } = await params;
  const found = await resolveAssetPath(loaded.contentRoot, path);
  if (!found) return NOT_FOUND();

  const etag = `"${found.size.toString(16)}-${Math.floor(found.mtimeMs).toString(16)}"`;
  const headers = assetHeaders(found.type, found.size, etag);
  if (request.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers: { ETag: etag, "Cache-Control": headers["Cache-Control"] as string } });

  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "");
  if (range && (range[1] || range[2])) {
    let start = range[1] ? Number(range[1]) : found.size - Number(range[2]);
    let end = range[1] && range[2] ? Number(range[2]) : found.size - 1;
    start = Math.max(0, start);
    end = Math.min(end, found.size - 1);
    if (start > end || start >= found.size) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${found.size}` } });
    const stream = Readable.toWeb(createReadStream(found.file, { start, end })) as ReadableStream;
    return new Response(stream, { status: 206, headers: { ...headers, "Content-Length": String(end - start + 1), "Content-Range": `bytes ${start}-${end}/${found.size}` } });
  }
  return new Response(Readable.toWeb(createReadStream(found.file)) as ReadableStream, { headers });
}
