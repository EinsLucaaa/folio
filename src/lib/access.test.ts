import { describe, expect, it } from "vitest";

import { isAdminIdentity, isAllowedIdentity, isPublicPath, parseList, safeNext, toGroups, type AccessPolicy, type Identity } from "./access";

const policy = (overrides: Partial<AccessPolicy> = {}): AccessPolicy => ({ allowedUsers: [], allowedEmailDomains: [], allowedGroups: [], adminUsers: [], adminGroups: [], legacyGithubAdmins: [], ...overrides });
const identity = (overrides: Partial<Identity> = {}): Identity => ({ provider: "oidc", id: "user-1", login: "luca", email: "luca@tanomc.net", groups: [], ...overrides });

describe("parseList", () => {
  it("splits on commas and new lines, trims and lower-cases", () => {
    expect(parseList(" Staff, Builders\nAdmins ,, ")).toEqual(["staff", "builders", "admins"]);
    expect(parseList(undefined)).toEqual([]);
  });
});

describe("isAllowedIdentity", () => {
  it("lets every signed-in user in when no rule is set", () => {
    expect(isAllowedIdentity(identity(), policy())).toBe(true);
  });

  it("matches users by login, email or id, ignoring case", () => {
    expect(isAllowedIdentity(identity({ login: "Luca" }), policy({ allowedUsers: ["luca"] }))).toBe(true);
    expect(isAllowedIdentity(identity(), policy({ allowedUsers: ["luca@tanomc.net"] }))).toBe(true);
    expect(isAllowedIdentity(identity({ id: "ABC" }), policy({ allowedUsers: ["abc"] }))).toBe(true);
    expect(isAllowedIdentity(identity(), policy({ allowedUsers: ["someone"] }))).toBe(false);
  });

  it("matches groups and email domains", () => {
    expect(isAllowedIdentity(identity({ groups: ["Staff"] }), policy({ allowedGroups: ["staff"] }))).toBe(true);
    expect(isAllowedIdentity(identity({ groups: ["players"] }), policy({ allowedGroups: ["staff"] }))).toBe(false);
    expect(isAllowedIdentity(identity(), policy({ allowedEmailDomains: ["tanomc.net"] }))).toBe(true);
    expect(isAllowedIdentity(identity({ email: "x@evil.net" }), policy({ allowedEmailDomains: ["tanomc.net"] }))).toBe(false);
  });

  it("does not treat a lookalike domain as a match", () => {
    expect(isAllowedIdentity(identity({ email: "x@tanomc.net.evil.com" }), policy({ allowedEmailDomains: ["tanomc.net"] }))).toBe(false);
  });

  it("always lets administrators in", () => {
    expect(isAllowedIdentity(identity({ login: "root" }), policy({ allowedGroups: ["staff"], adminUsers: ["root"] }))).toBe(true);
  });

  it("denies an identity without any claim when rules exist", () => {
    expect(isAllowedIdentity(identity({ login: undefined, email: undefined }), policy({ allowedUsers: ["luca"] }))).toBe(false);
  });
});

describe("isAdminIdentity", () => {
  it("matches admin users and admin groups", () => {
    expect(isAdminIdentity(identity(), policy({ adminUsers: ["luca"] }))).toBe(true);
    expect(isAdminIdentity(identity({ groups: ["admins"] }), policy({ adminGroups: ["admins"] }))).toBe(true);
    expect(isAdminIdentity(identity(), policy())).toBe(false);
  });

  it("applies the legacy GitHub list to GitHub identities only", () => {
    const github = identity({ provider: "github", id: "583231", login: "octocat", email: undefined });
    expect(isAdminIdentity(github, policy({ legacyGithubAdmins: ["octocat"] }))).toBe(true);
    expect(isAdminIdentity(identity({ login: "octocat" }), policy({ legacyGithubAdmins: ["octocat"] }))).toBe(false);
  });
});

describe("safeNext", () => {
  it("keeps local paths", () => {
    expect(safeNext("/guide/start?x=1#top")).toBe("/guide/start?x=1#top");
  });

  it("refuses everything that could leave the site or loop", () => {
    for (const bad of ["https://evil.com", "//evil.com", "/\\evil.com", "javascript:alert(1)", "", null, undefined, "/sign-in?next=/", "/api/auth/x", "/forbidden", "/a\nb"]) expect(safeNext(bad)).toBe("/");
  });
});

describe("toGroups", () => {
  it("accepts arrays, space or comma separated strings and ignores the rest", () => {
    expect(toGroups(["a", "b", 3])).toEqual(["a", "b"]);
    expect(toGroups("a b,c")).toEqual(["a", "b", "c"]);
    expect(toGroups(undefined)).toEqual([]);
    expect(toGroups({})).toEqual([]);
  });
});

describe("isPublicPath", () => {
  it("keeps sign-in, auth, health, webhook and setup reachable", () => {
    for (const path of ["/sign-in", "/forbidden", "/api/auth/oauth2/callback/oidc", "/api/health", "/api/sync", "/setup", "/api/setup/test", "/robots.txt"]) expect(isPublicPath(path)).toBe(true);
  });

  it("protects the docs and every machine-readable route", () => {
    for (const path of ["/", "/guide/start", "/guide/start.md", "/search-index.json", "/llms.txt", "/sitemap.xml", "/feed.xml", "/assets/x/logo.png", "/og/home", "/admin", "/api/admin/settings"]) expect(isPublicPath(path)).toBe(false);
  });
});
