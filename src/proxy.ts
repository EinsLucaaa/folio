import { NextResponse, type NextRequest } from "next/server";

import { isPublicPath, safeNext } from "@/lib/access";
import { viewerFromHeaders } from "@/lib/auth";
import { authEnabled, env, isConfigured } from "@/lib/env";

const wantsPage = (request: NextRequest) => request.method === "GET" && (request.headers.get("accept") ?? "").includes("text/html");

/**
 * Until Folio is configured every page leads to the setup wizard, and the API says so instead of failing. Once it is,
 * REQUIRE_LOGIN keeps everyone out who has not signed in with an account the allow lists accept.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (!isConfigured()) {
    if (pathname.startsWith("/setup") || pathname.startsWith("/api/setup") || pathname === "/api/health") return NextResponse.next();
    if (wantsPage(request)) return NextResponse.redirect(new URL("/setup", request.url));
    return Response.json({ error: { code: "NOT_CONFIGURED", message: "Folio is not set up yet. Open /setup in a browser." } }, { status: 503 });
  }

  if (!env.REQUIRE_LOGIN || isPublicPath(pathname)) return NextResponse.next();

  // A private site without a working sign in must stay closed, not fall open.
  if (!authEnabled()) {
    return Response.json({ error: { code: "SIGN_IN_NOT_CONFIGURED", message: "REQUIRE_LOGIN is on but no sign-in provider is configured." } }, { status: 503 });
  }

  const viewer = await viewerFromHeaders(request.headers);
  if (viewer?.isAllowed) return NextResponse.next();

  if (!wantsPage(request)) {
    return Response.json({ error: { code: viewer ? "FORBIDDEN" : "UNAUTHORIZED", message: viewer ? "This account may not read these docs." : "Sign in to read these docs." } }, { status: viewer ? 403 : 401 });
  }
  if (viewer) return NextResponse.redirect(new URL("/forbidden", request.url));
  const target = new URL("/sign-in", env.NEXT_PUBLIC_APP_URL ?? request.url);
  target.searchParams.set("next", safeNext(pathname + search));
  return NextResponse.redirect(target);
}

export const config = { matcher: ["/((?!_next/|favicon.ico|icon.svg|icon|apple-icon|robots.txt|.well-known/).*)"] };
