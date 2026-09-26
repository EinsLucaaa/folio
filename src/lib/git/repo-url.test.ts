import { describe, expect, it } from "vitest";

import { isPrivateAddress, parseRepoUrl, webBase } from "@/lib/git/repo-url";

const ok = (input: string, allowFile = false) => {
  const parsed = parseRepoUrl(input, { allowFile });
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.repo;
};

describe("parseRepoUrl", () => {
  it("accepts https and ssh remotes", () => {
    expect(ok("https://github.com/EinsLucaaa/docs.git")).toMatchObject({ kind: "https", host: "github.com", path: "EinsLucaaa/docs" });
    expect(ok("https://github.com/EinsLucaaa/docs/").url).toBe("https://github.com/EinsLucaaa/docs");
    expect(ok("ssh://git@git.example.com:2222/team/docs.git")).toMatchObject({ kind: "ssh", url: "ssh://git@git.example.com:2222/team/docs.git" });
  });
  it("turns scp-like addresses into ssh URLs", () => {
    expect(ok("git@github.com:EinsLucaaa/docs.git")).toMatchObject({ kind: "ssh", url: "ssh://git@github.com/EinsLucaaa/docs.git", path: "EinsLucaaa/docs" });
  });
  it("refuses file, local paths and other protocols in production", () => {
    for (const bad of ["file:///tmp/repo", "/tmp/repo", "./repo", "../repo", "http://github.com/a/b", "git://github.com/a/b", "ftp://x.com/a/b", "ext::sh -c id", "javascript:alert(1)"]) {
      expect(parseRepoUrl(bad).ok, bad).toBe(false);
    }
  });
  it("allows file:// only when asked", () => {
    expect(ok("file:///tmp/remote.git", true)).toMatchObject({ kind: "file" });
  });
  it("refuses option injection, credentials and odd characters", () => {
    for (const bad of ["--upload-pack=touch /tmp/x", "-oProxyCommand=id", "https://user:pw@github.com/a/b", "https://token@github.com/a/b", "https://github.com/a/b?x=1", "https://github.com/a/b#frag", "https://github.com/a b/c", "ssh://-oProxyCommand=x@host/a/b", "https://localhost/a/b", "https://app.localhost/a/b", "https://exa mple.com/a/b"]) {
      expect(parseRepoUrl(bad).ok, bad).toBe(false);
    }
  });
});

describe("isPrivateAddress", () => {
  it("flags private, loopback and link-local ranges", () => {
    for (const address of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "0.0.0.0", "100.64.0.1", "::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1"]) expect(isPrivateAddress(address), address).toBe(true);
  });
  it("lets public addresses through", () => {
    for (const address of ["8.8.8.8", "140.82.112.3", "172.32.0.1", "2606:4700::1"]) expect(isPrivateAddress(address), address).toBe(false);
  });
});

describe("webBase", () => {
  it("knows GitHub, GitLab and Codeberg", () => {
    expect(webBase(ok("git@github.com:a/b.git"))).toEqual({ host: "github", base: "https://github.com/a/b" });
    expect(webBase(ok("https://gitlab.com/g/p.git"))?.host).toBe("gitlab");
    expect(webBase(ok("https://git.example.com/a/b.git"))).toBeNull();
  });
});
