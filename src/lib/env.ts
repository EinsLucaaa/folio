import { AsyncLocalStorage } from "node:async_hooks";
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

import { z } from "zod";

const optionalText = z.string().min(1).optional();

export const envSchema = z.object({
  FOLIO_CONFIG_PATH: z.string().min(1).default("./data/config.json"),
  /** Snapshots of the content repository and the sync state live here. */
  DATA_DIR: z.string().min(1).default("./data"),
  SETUP_TOKEN: z.string().min(8).optional(),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  NEXT_PUBLIC_APP_URL: z.url().default("http://localhost:3000"),
  TRUST_PROXY: z.stringbool().default(false),
  // The content repository.
  REPO_URL: optionalText,
  REPO_BRANCH: z.string().min(1).default("main"),
  REPO_SUBFOLDER: z.string().default(""),
  /** Access token for a private repository over https. Sent as a header, never put in a URL. */
  REPO_TOKEN: optionalText,
  REPO_TOKEN_USER: z.string().min(1).default("x-access-token"),
  /** Private key (PEM) of a read-only deploy key for a private repository over ssh. */
  REPO_DEPLOY_KEY: optionalText,
  // Sync.
  SYNC_INTERVAL_MINUTES: z.coerce.number().int().min(0).max(1440).default(5),
  SYNC_DEPTH: z.coerce.number().int().min(1).max(1000).default(100),
  /** Secret for POST /api/sync. Without it the webhook endpoint is off. */
  SYNC_SECRET: z.string().min(16).optional(),
  /** Allow repositories on private network addresses (an internal Git server). Off by default. */
  ALLOW_PRIVATE_HOSTS: z.stringbool().default(false),
  // Sign in with GitHub (Better Auth). It only protects /admin. Off unless all three are set.
  BETTER_AUTH_SECRET: z.string().min(32).optional(),
  GITHUB_CLIENT_ID: optionalText,
  GITHUB_CLIENT_SECRET: optionalText,
  /** Comma-separated GitHub logins or numeric ids that may open /admin. Kept for GitHub sign in; ADMIN_USERS covers every provider. */
  ADMIN_GITHUB_USERS: z.string().default(""),
  // Sign in with any OpenID Connect or OAuth 2.0 provider, for example Tano ID, Keycloak, Authentik or Google.
  /** Address of the provider. Folio reads `<issuer>/.well-known/openid-configuration`. */
  OIDC_ISSUER: z.url().optional(),
  OIDC_CLIENT_ID: optionalText,
  OIDC_CLIENT_SECRET: optionalText,
  /** Text of the sign-in button, for example "Tano ID". */
  OIDC_NAME: z.string().min(1).max(40).default("Single sign-on"),
  OIDC_SCOPES: z.string().min(1).default("openid profile email"),
  OIDC_PKCE: z.stringbool().default(true),
  /** For plain OAuth 2.0 providers without discovery: set all three. They override what discovery reports. */
  OIDC_AUTHORIZATION_URL: z.url().optional(),
  OIDC_TOKEN_URL: z.url().optional(),
  OIDC_USERINFO_URL: z.url().optional(),
  /** Claims Folio reads. The defaults fit Tano ID, Keycloak and most others. */
  OIDC_LOGIN_CLAIM: z.string().min(1).default("preferred_username"),
  OIDC_GROUPS_CLAIM: z.string().min(1).default("groups"),
  // Who may do what, whichever provider they came from. Names are logins, emails or ids; comparisons ignore case.
  /** Everyone must sign in to read anything. Use it for internal docs. */
  REQUIRE_LOGIN: z.stringbool().default(false),
  /** Hours until Folio asks the provider again. Roles and groups are read at sign in, so this is also how long a change takes to apply. */
  SESSION_HOURS: z.coerce.number().int().min(1).max(720).default(12),
  /** With REQUIRE_LOGIN: only these may read. All three empty means every user who can sign in. */
  ALLOWED_USERS: z.string().default(""),
  ALLOWED_EMAIL_DOMAINS: z.string().default(""),
  ALLOWED_GROUPS: z.string().default(""),
  /** May open /admin (and always read). Replaces ADMIN_GITHUB_USERS for new setups. */
  ADMIN_USERS: z.string().default(""),
  ADMIN_GROUPS: z.string().default(""),
});

export type Env = z.infer<typeof envSchema>;

/**
 * Settings come from three places, strongest first: a scoped override (used to test settings during setup),
 * environment variables, and the config file the setup wizard writes. Anything missing falls back to a default.
 */
const overrides = new AsyncLocalStorage<Record<string, string>>();
export const withConfigOverride = <T>(values: Record<string, string>, run: () => Promise<T>): Promise<T> => overrides.run(values, run);

export const configFilePath = (): string => resolve(/*turbopackIgnore: true*/ process.env.FOLIO_CONFIG_PATH ?? "./data/config.json");

let fileCache: { path: string; mtimeMs: number; checkedAt: number; values: Record<string, string> | null } | null = null;

/** The wizard's config file, re-read when it changes (checked at most once a second). */
export function readConfigFile(): Record<string, string> | null {
  const path = configFilePath();
  const now = Date.now();
  if (fileCache && fileCache.path === path && now - fileCache.checkedAt < 1000) return fileCache.values;
  let next: typeof fileCache;
  try {
    const stat = statSync(path);
    if (fileCache && fileCache.path === path && fileCache.mtimeMs === stat.mtimeMs) next = { ...fileCache, checkedAt: now };
    else next = { path, mtimeMs: stat.mtimeMs, checkedAt: now, values: JSON.parse(readFileSync(path, "utf8")) as Record<string, string> };
  } catch {
    next = { path, mtimeMs: 0, checkedAt: now, values: null };
  }
  fileCache = next;
  return next.values;
}

/** Writes the config file readable by the server user only. It holds tokens and keys. */
export function writeConfigFile(values: Record<string, string>): void {
  const path = configFilePath();
  mkdirSync(dirname(path), { recursive: true });
  const temp = `${path}.${process.pid}.tmp`;
  writeFileSync(temp, `${JSON.stringify(values, null, 2)}\n`, { mode: 0o600 });
  chmodSync(temp, 0o600);
  renameSync(temp, path);
  fileCache = null;
  cached = null;
}

/** False on a fresh install: no config file and no repository set. The wizard runs until this is true. */
export const isConfigured = (): boolean => existsSync(/*turbopackIgnore: true*/ configFilePath()) || Boolean(process.env.REPO_URL);

const definedEnv = (): Record<string, string> => Object.fromEntries(Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined && entry[1] !== ""));

export function parseEnv(source: Record<string, string | undefined>): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) throw new Error(`Invalid environment configuration: ${z.prettifyError(parsed.error)}`);
  return parsed.data;
}

let cached: { key: string; value: Env } | null = null;

function current(): Env {
  const override = overrides.getStore();
  const file = readConfigFile();
  const source = { ...(file ?? {}), ...definedEnv(), ...(override ?? {}) };
  if (override) return parseEnv(source);
  const key = JSON.stringify(source);
  if (!cached || cached.key !== key) cached = { key, value: parseEnv(source) };
  return cached.value;
}

/** Live view of the settings. Reading a property always reflects the latest file, environment and override. */
export const env: Env = new Proxy({} as Env, {
  get: (_target, property) => current()[property as keyof Env],
  has: (_target, property) => property in current(),
  ownKeys: () => Reflect.ownKeys(current()),
  getOwnPropertyDescriptor: (_target, property) => ({ enumerable: true, configurable: true, value: current()[property as keyof Env] }),
});

export const githubConfigured = (): boolean => Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET);

/** An OpenID Connect provider (discovery) or a plain OAuth 2.0 provider (all three endpoints). */
export const oidcConfigured = (): boolean => Boolean(env.OIDC_CLIENT_ID && env.OIDC_CLIENT_SECRET && (env.OIDC_ISSUER || (env.OIDC_AUTHORIZATION_URL && env.OIDC_TOKEN_URL && env.OIDC_USERINFO_URL)));

/** Sign in is optional. It guards /admin and, with REQUIRE_LOGIN, the whole site. Without a provider there is no admin area. */
export const authEnabled = (): boolean => Boolean(env.BETTER_AUTH_SECRET && (githubConfigured() || oidcConfigured()));

/** The site is private and sign in works. If REQUIRE_LOGIN is set but sign in is not, the proxy refuses to serve instead of opening up. */
export const siteIsPrivate = (): boolean => env.REQUIRE_LOGIN;

export const isProduction = (): boolean => env.NODE_ENV === "production";
