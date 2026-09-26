import "server-only";

import { headers } from "next/headers";
import { betterAuth } from "better-auth";

import { isAdminUser } from "@/lib/admin";
import { authEnabled, env } from "@/lib/env";

/**
 * Sign in with GitHub, without an auth database. Better Auth runs stateless: the session and the linked account live
 * in an encrypted cookie, and the OAuth state travels in a cookie too. Folio stores nothing about users. Sign in only
 * decides who may open /admin.
 */
function createAuth() {
  return betterAuth({
    baseURL: env.NEXT_PUBLIC_APP_URL,
    secret: env.BETTER_AUTH_SECRET,
    socialProviders: {
      github: {
        clientId: env.GITHUB_CLIENT_ID ?? "",
        clientSecret: env.GITHUB_CLIENT_SECRET ?? "",
      },
    },
    session: { expiresIn: 60 * 60 * 24 * 30, cookieCache: { enabled: true, maxAge: 60 * 60 * 24 * 30, strategy: "jwe", refreshCache: true } },
    account: { storeStateStrategy: "cookie", storeAccountCookie: true },
  });
}

const globalForAuth = globalThis as unknown as { folioAuth?: { key: string; auth: ReturnType<typeof createAuth> } };

export function getAuth(): ReturnType<typeof createAuth> | null {
  if (!authEnabled()) return null;
  // Rebuilt when the GitHub settings change, e.g. after the setup wizard saved them.
  const key = JSON.stringify([env.BETTER_AUTH_SECRET, env.GITHUB_CLIENT_ID, env.GITHUB_CLIENT_SECRET, env.NEXT_PUBLIC_APP_URL]);
  if (globalForAuth.folioAuth?.key !== key) globalForAuth.folioAuth = { key, auth: createAuth() };
  return globalForAuth.folioAuth.auth;
}

export type Viewer = { login: string; image: string | null; isAdmin: boolean };

const loginCache = new Map<string, { login: string | null; expires: number }>();

/** The GitHub login for a numeric id, from the public API. Cached; null when GitHub cannot be reached. */
async function githubLogin(id: string): Promise<string | null> {
  const cached = loginCache.get(id);
  if (cached && cached.expires > Date.now()) return cached.login;
  let login: string | null = null;
  try {
    const response = await fetch(`https://api.github.com/user/${encodeURIComponent(id)}`, { headers: { Accept: "application/vnd.github+json", "User-Agent": "folio" }, signal: AbortSignal.timeout(3000) });
    if (response.ok) login = ((await response.json()) as { login?: string }).login ?? null;
  } catch { /* keep null: admins can still be matched by numeric id */ }
  loginCache.set(id, { login, expires: Date.now() + (login ? 24 * 3600_000 : 60_000) });
  return login;
}

/**
 * The signed-in user of the current request, or null. The identity is the GitHub account id from the account cookie:
 * it is stable across devices, unlike the random user id Better Auth creates in stateless mode.
 */
export async function getViewer(): Promise<Viewer | null> {
  // Screenshots and local work without a GitHub app. Never available in a production build.
  if (process.env.NODE_ENV !== "production" && process.env.FOLIO_DEV_ADMIN === "1") return { login: "preview", image: null, isAdmin: true };
  const auth = getAuth();
  if (!auth) return null;
  try {
    const requestHeaders = await headers();
    const session = await auth.api.getSession({ headers: requestHeaders });
    if (!session) return null;
    const accounts = await auth.api.listUserAccounts({ headers: requestHeaders });
    const githubId = accounts.find((account) => account.providerId === "github")?.accountId;
    if (!githubId) return null;
    const login = await githubLogin(githubId);
    const user = session.user as { name?: string; image?: string | null };
    return { login: login ?? user.name ?? "GitHub user", image: user.image ?? null, isAdmin: isAdminUser(githubId, login ?? undefined, env.ADMIN_GITHUB_USERS) };
  } catch {
    return null;
  }
}
