import { headers } from "next/headers";

import { env } from "@/lib/env";

/**
 * The address this request came in on, for absolute URLs in link previews. A preview image must be reachable from
 * outside (Discord, Slack and Google fetch it from their servers), so localhost or a stale build-time value would
 * break it. The forwarded headers are only trusted when TRUST_PROXY is on.
 */
export async function requestOrigin(): Promise<string> {
  const requestHeaders = await headers();
  const host = (env.TRUST_PROXY ? requestHeaders.get("x-forwarded-host") : null) ?? requestHeaders.get("host");
  if (!host) return env.NEXT_PUBLIC_APP_URL;
  const forwardedProto = env.TRUST_PROXY ? requestHeaders.get("x-forwarded-proto")?.split(",")[0]?.trim() : null;
  const local = /^(localhost|127\.|\[::1\])/.test(host);
  return `${forwardedProto ?? (local ? "http" : new URL(env.NEXT_PUBLIC_APP_URL).protocol.replace(":", ""))}://${host}`;
}
