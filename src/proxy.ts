import { NextResponse, type NextRequest } from "next/server";

import { isConfigured } from "@/lib/env";

/** Until Folio is configured every page leads to the setup wizard, and the API says so instead of failing. */
export function proxy(request: NextRequest) {
  if (isConfigured()) return NextResponse.next();
  const { pathname } = request.nextUrl;
  if (pathname.startsWith("/setup") || pathname.startsWith("/api/setup") || pathname === "/api/health") return NextResponse.next();
  const isPage = request.method === "GET" && (request.headers.get("accept") ?? "").includes("text/html");
  if (isPage) return NextResponse.redirect(new URL("/setup", request.url));
  return Response.json({ error: { code: "NOT_CONFIGURED", message: "Folio is not set up yet. Open /setup in a browser." } }, { status: 503 });
}

export const config = { matcher: ["/((?!_next/|favicon.ico|icon.svg|icon|apple-icon|robots.txt|.well-known/).*)"] };
