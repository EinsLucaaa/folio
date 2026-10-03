/**
 * Who may read the docs and who may open /admin, decided from the claims the identity provider sent. Pure functions with
 * no I/O, so the rules are easy to test and the same code runs in the proxy and in server components.
 */

export interface Identity {
  /** "github" or "oidc". */
  provider: string;
  /** The provider's stable id for the account (the `sub` claim for OpenID Connect). */
  id: string;
  /** The short name people know: GitHub login, `preferred_username` or similar. */
  login?: string;
  name?: string;
  email?: string;
  image?: string | null;
  groups: string[];
}

export interface AccessPolicy {
  /** Logins, emails or ids. Empty together with the other allow lists means: everyone who can sign in. */
  allowedUsers: string[];
  /** Email domains such as `tanomc.net`. */
  allowedEmailDomains: string[];
  allowedGroups: string[];
  adminUsers: string[];
  adminGroups: string[];
  /** GitHub logins or ids kept from the first version of Folio. They only count for GitHub identities. */
  legacyGithubAdmins: string[];
}

/** "a, B ,c" becomes ["a", "b", "c"]. Everything is compared in lower case. */
export function parseList(value: string | undefined | null): string[] {
  return (value ?? "").split(/[,\n]/).map((entry) => entry.trim().toLowerCase()).filter(Boolean);
}

const lower = (value: string | undefined): string | undefined => value?.toLowerCase();

function matchesUser(identity: Identity, list: string[]): boolean {
  if (list.length === 0) return false;
  return [lower(identity.id), lower(identity.login), lower(identity.email)].some((candidate) => candidate !== undefined && list.includes(candidate));
}

function inGroups(identity: Identity, list: string[]): boolean {
  if (list.length === 0) return false;
  return identity.groups.some((group) => list.includes(group.toLowerCase()));
}

export function isAdminIdentity(identity: Identity, policy: AccessPolicy): boolean {
  if (matchesUser(identity, policy.adminUsers) || inGroups(identity, policy.adminGroups)) return true;
  return identity.provider === "github" && matchesUser(identity, policy.legacyGithubAdmins);
}

/** True when no allow rule exists, otherwise the identity must satisfy at least one. Administrators are always allowed in. */
export function isAllowedIdentity(identity: Identity, policy: AccessPolicy): boolean {
  if (isAdminIdentity(identity, policy)) return true;
  const restricted = policy.allowedUsers.length + policy.allowedEmailDomains.length + policy.allowedGroups.length > 0;
  if (!restricted) return true;
  if (matchesUser(identity, policy.allowedUsers) || inGroups(identity, policy.allowedGroups)) return true;
  const domain = identity.email?.split("@")[1]?.toLowerCase();
  return domain !== undefined && policy.allowedEmailDomains.includes(domain);
}

/** A same-site path to return to after sign in. Anything else (other hosts, protocol-relative URLs) becomes "/". */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\") || /[\r\n]/.test(next)) return "/";
  if (next.startsWith("/sign-in") || next.startsWith("/forbidden") || next.startsWith("/api/")) return "/";
  return next;
}

/** Pulls a group list out of a claim that may be an array, a string or missing. */
export function toGroups(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((entry): entry is string => typeof entry === "string");
  if (typeof value === "string") return value.split(/[\s,]+/).filter(Boolean);
  return [];
}

/** Paths that stay reachable without signing in, even when the site is private. */
export function isPublicPath(pathname: string): boolean {
  return (
    pathname === "/sign-in" || pathname.startsWith("/sign-in/") || pathname === "/forbidden" ||
    pathname.startsWith("/api/auth/") || pathname === "/api/health" || pathname === "/api/sync" ||
    pathname.startsWith("/setup") || pathname.startsWith("/api/setup") || pathname === "/robots.txt"
  );
}
