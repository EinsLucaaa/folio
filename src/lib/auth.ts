import "server-only";

import { headers } from "next/headers";
import { betterAuth } from "better-auth";
import { genericOAuth } from "better-auth/plugins/generic-oauth";

import { isAdminIdentity, isAllowedIdentity, parseList, toGroups, type AccessPolicy, type Identity } from "@/lib/access";
import { authEnabled, env, githubConfigured, oidcConfigured } from "@/lib/env";

/** The provider id of the generic OpenID Connect login. The callback is `/api/auth/callback/oidc`. */
export const OIDC_PROVIDER = "oidc";

type Claims = Record<string, unknown>;

const text = (value: unknown): string | undefined => (typeof value === "string" && value.trim() ? value.trim() : undefined);

/**
 * Sign in with GitHub and/or any OpenID Connect provider, without an auth database. Better Auth runs stateless: the
 * session lives in an encrypted cookie and the OAuth state travels in a cookie too. Folio stores nothing about users.
 * The provider's claims (id, login, groups) stay in the account cookie; sign in decides who may read a private site and
 * who may open /admin.
 */
function createAuth() {
  return betterAuth({
    baseURL: env.NEXT_PUBLIC_APP_URL,
    secret: env.BETTER_AUTH_SECRET,
    socialProviders: githubConfigured() ? { github: { clientId: env.GITHUB_CLIENT_ID ?? "", clientSecret: env.GITHUB_CLIENT_SECRET ?? "" } } : {},
    plugins: oidcConfigured()
      ? [
          genericOAuth({
            config: [
              {
                providerId: OIDC_PROVIDER,
                clientId: env.OIDC_CLIENT_ID ?? "",
                clientSecret: env.OIDC_CLIENT_SECRET,
                discoveryUrl: env.OIDC_ISSUER ? `${env.OIDC_ISSUER.replace(/\/+$/, "")}/.well-known/openid-configuration` : undefined,
                authorizationUrl: env.OIDC_AUTHORIZATION_URL,
                tokenUrl: env.OIDC_TOKEN_URL,
                userInfoUrl: env.OIDC_USERINFO_URL,
                scopes: env.OIDC_SCOPES.split(/[\s,]+/).filter(Boolean),
                pkce: env.OIDC_PKCE,
                mapProfileToUser: (profile: Claims) => ({
                  name: text(profile.name) ?? text(profile[env.OIDC_LOGIN_CLAIM]) ?? text(profile.preferred_username),
                  email: text(profile.email),
                  image: text(profile.picture) ?? text(profile.avatar_url),
                }),
              },
            ],
          }),
        ]
      : [],
    session: {
      expiresIn: 60 * 60 * env.SESSION_HOURS,
      cookieCache: { enabled: true, maxAge: 60 * 60 * env.SESSION_HOURS, strategy: "jwe", refreshCache: false },
    },
    account: { storeStateStrategy: "cookie", storeAccountCookie: true },
  });
}

const globalForAuth = globalThis as unknown as { folioAuth?: { key: string; auth: ReturnType<typeof createAuth> } };

export function getAuth(): ReturnType<typeof createAuth> | null {
  if (!authEnabled()) return null;
  // Rebuilt when the sign-in settings change, e.g. after the setup wizard saved them.
  const key = JSON.stringify([
    env.BETTER_AUTH_SECRET, env.GITHUB_CLIENT_ID, env.GITHUB_CLIENT_SECRET, env.NEXT_PUBLIC_APP_URL, env.SESSION_HOURS,
    env.OIDC_ISSUER, env.OIDC_CLIENT_ID, env.OIDC_CLIENT_SECRET, env.OIDC_SCOPES, env.OIDC_PKCE, env.OIDC_AUTHORIZATION_URL,
    env.OIDC_TOKEN_URL, env.OIDC_USERINFO_URL, env.OIDC_LOGIN_CLAIM, env.OIDC_GROUPS_CLAIM,
  ]);
  if (globalForAuth.folioAuth?.key !== key) globalForAuth.folioAuth = { key, auth: createAuth() };
  return globalForAuth.folioAuth.auth;
}

export function accessPolicy(): AccessPolicy {
  return {
    allowedUsers: parseList(env.ALLOWED_USERS),
    allowedEmailDomains: parseList(env.ALLOWED_EMAIL_DOMAINS),
    allowedGroups: parseList(env.ALLOWED_GROUPS),
    adminUsers: parseList(env.ADMIN_USERS),
    adminGroups: parseList(env.ADMIN_GROUPS),
    legacyGithubAdmins: parseList(env.ADMIN_GITHUB_USERS),
  };
}

/** Which sign-in buttons to show. */
export function signInMethods(): { id: string; label: string }[] {
  const methods: { id: string; label: string }[] = [];
  if (oidcConfigured()) methods.push({ id: OIDC_PROVIDER, label: env.OIDC_NAME });
  if (githubConfigured()) methods.push({ id: "github", label: "GitHub" });
  return methods;
}

export type Viewer = { login: string; image: string | null; isAdmin: boolean; isAllowed: boolean; identity: Identity };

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

const userinfoCache = new Map<string, { claims: Claims; expires: number }>();

/** The claims of the ID token, or of the userinfo endpoint when the provider sends no ID token. Empty if neither works. */
async function oidcClaims(auth: ReturnType<typeof createAuth>, requestHeaders: Headers): Promise<Claims> {
  try {
    const tokens = await auth.api.getAccessToken({ body: { useAccountCookie: true }, headers: requestHeaders });
    if (tokens.idToken) {
      // The cookie is encrypted by Folio, and Better Auth verified the token's signature at sign in. Decoding is enough.
      const payload = tokens.idToken.split(".")[1];
      if (payload) return JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Claims;
    }
    const key = tokens.accessToken ?? "";
    const cached = key ? userinfoCache.get(key) : undefined;
    if (cached && cached.expires > Date.now()) return cached.claims;
    const info = await auth.api.accountInfo({ query: { useAccountCookie: true }, headers: requestHeaders });
    const claims = (info.data ?? {}) as Claims;
    if (key) {
      if (userinfoCache.size > 500) userinfoCache.clear();
      userinfoCache.set(key, { claims, expires: Date.now() + 60_000 });
    }
    return claims;
  } catch { /* no claims: the identity has no groups and no login */ }
  return {};
}

/**
 * The signed-in user of the current request, or null. The identity is the provider's own account id: it is stable across
 * devices, unlike the random user id Better Auth creates in stateless mode.
 */
export async function getViewer(): Promise<Viewer | null> {
  return viewerFromHeaders(await headers());
}

/** Same as getViewer for code that has the request headers at hand, such as the proxy. */
export async function viewerFromHeaders(requestHeaders: Headers): Promise<Viewer | null> {
  // Screenshots and local work without a provider. Never available in a production build.
  if (process.env.NODE_ENV !== "production" && process.env.FOLIO_DEV_ADMIN === "1") {
    return { login: "preview", image: null, isAdmin: true, isAllowed: true, identity: { provider: "dev", id: "preview", login: "preview", groups: [] } };
  }
  const auth = getAuth();
  if (!auth) return null;
  try {
    const session = await auth.api.getSession({ headers: requestHeaders });
    if (!session) return null;
    const user = session.user as { name?: string; email?: string; image?: string | null };
    const accounts = await auth.api.listUserAccounts({ headers: requestHeaders });
    const account = accounts.find((entry) => entry.providerId === OIDC_PROVIDER) ?? accounts.find((entry) => entry.providerId === "github");
    if (!account) return null;
    let identity: Identity;
    if (account.providerId === "github") {
      const login = (await githubLogin(account.accountId)) ?? undefined;
      identity = { provider: "github", id: account.accountId, login, name: user.name, email: user.email, image: user.image ?? null, groups: [] };
    } else {
      // Stateless sessions keep no custom user fields, so the claims come from the ID token in the encrypted account cookie.
      const claims = await oidcClaims(auth, requestHeaders);
      const login = text(claims[env.OIDC_LOGIN_CLAIM]) ?? text(claims.preferred_username) ?? text(claims.login) ?? text(claims.email) ?? user.name;
      identity = { provider: OIDC_PROVIDER, id: text(claims.sub) ?? account.accountId, login, name: user.name, email: user.email, image: user.image ?? null, groups: toGroups(claims[env.OIDC_GROUPS_CLAIM]) };
    }
    const policy = accessPolicy();
    return {
      login: identity.login ?? identity.name ?? "User",
      image: identity.image ?? null,
      isAdmin: isAdminIdentity(identity, policy),
      isAllowed: isAllowedIdentity(identity, policy),
      identity,
    };
  } catch {
    return null;
  }
}
