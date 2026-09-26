import { execFileSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { assertPublicHost, parseRepoUrl } from "@/lib/git/repo-url";
import type { RepoConfig } from "@/lib/git/git";
import { loadSnapshot } from "@/lib/sync/store";
import { readState } from "@/lib/sync/state";
import { syncOnce } from "@/lib/sync/sync";

let base = "";
let bare = "";
let work = "";
let data = "";

const git = (args: string[], cwd: string, date?: string) =>
  execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false", ...args], { cwd, env: { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date, GIT_CONFIG_GLOBAL: "/dev/null" }, stdio: "pipe" }).toString();
const put = async (path: string, content: string) => { await mkdir(dirname(join(work, path)), { recursive: true }); await writeFile(join(work, path), content); };
const commit = (message: string, date: string) => { git(["add", "-A"], work); git(["commit", "-m", message], work, date); git(["push", "origin", "main"], work); };

const config = (over: Partial<RepoConfig> = {}): RepoConfig => ({ url: `file://${bare}`, branch: "main", subfolder: "", depth: 50, allowPrivate: false, allowFile: true, ...over });
const sync = (over: Partial<RepoConfig> = {}, force = false) => syncOnce({ repo: config(over), dataDir: data, trigger: "test", force });

beforeAll(async () => {
  base = await mkdtemp(join(tmpdir(), "folio-sync-"));
  bare = join(base, "remote.git");
  work = join(base, "work");
  data = join(base, "data");
  git(["init", "--bare", "-b", "main", bare], base);
  git(["clone", bare, work], base);
  await put("index.md", "# Home\n\nWelcome to the test docs, this is a sentence.");
  await put("guide/intro.md", "# Intro\n\nFirst version.");
  await put("docs/inner.md", "# Inner\n\nInside a subfolder.");
  commit("first", "2026-01-01T10:00:00Z");
});
afterAll(() => rm(base, { recursive: true, force: true }));

describe("syncOnce", () => {
  it("clones, builds and swaps in the first version", async () => {
    const result = await sync();
    expect(result).toMatchObject({ status: "updated", pages: 3 });
    const loaded = loadSnapshot(data);
    expect(loaded?.snapshot.pages["guide/intro"]?.title).toBe("Intro");
    expect(loaded?.snapshot.commitMessage).toBe("first");
    expect(loaded?.snapshot.pages["guide/intro"]?.updated).toContain("2026-01-01");
    expect(existsSync(join(loaded!.dir, "repo", ".git"))).toBe(false);
    expect(readState(data).lastError).toBeNull();
  });

  it("does nothing when the branch has not moved", async () => {
    const before = readState(data).snapshot?.id;
    expect(await sync()).toMatchObject({ status: "unchanged" });
    expect(readState(data).snapshot?.id).toBe(before);
  });

  it("swaps to the new commit and takes per-file dates from the history", async () => {
    await put("guide/intro.md", "# Intro\n\nSecond version.");
    commit("second", "2026-02-01T10:00:00Z");
    const first = readState(data).snapshot?.id;
    expect(await sync()).toMatchObject({ status: "updated" });
    const loaded = loadSnapshot(data)!;
    expect(loaded.snapshot.id).not.toBe(first);
    expect(loaded.snapshot.pages["guide/intro"]?.raw).toContain("Second version");
    expect(loaded.snapshot.pages["guide/intro"]?.updated).toContain("2026-02-01");
    expect(loaded.snapshot.pages[""]?.updated).toContain("2026-01-01");
    expect(existsSync(join(data, "tmp", "x")) || readdirSync(join(data, "tmp")).length).toBe(0);
  });

  it("keeps serving the last good version when the remote fails, and recovers", async () => {
    const good = readState(data).snapshot!;
    await rename(bare, `${bare}.gone`);
    const failed = await sync();
    expect(failed.status).toBe("error");
    const state = readState(data);
    expect(state.snapshot?.id).toBe(good.id);
    expect(state.lastError).toBeTruthy();
    expect(loadSnapshot(data)?.snapshot.commit).toBe(good.commit);
    expect(readdirSync(join(data, "tmp"))).toEqual([]);
    await rename(`${bare}.gone`, bare);
    expect(await sync()).toMatchObject({ status: "unchanged" });
    expect(readState(data).lastError).toBeNull();
  });

  it("does not swap when the new content cannot be built", async () => {
    const good = readState(data).snapshot!;
    await put("index.md", "# Home");
    await rm(join(work, "guide"), { recursive: true });
    await rm(join(work, "docs"), { recursive: true });
    await rm(join(work, "index.md"));
    await put("readme.txt", "no markdown here");
    commit("remove everything", "2026-03-01T10:00:00Z");
    const result = await sync();
    expect(result).toMatchObject({ status: "error" });
    expect(readState(data).snapshot?.id).toBe(good.id);
    expect(loadSnapshot(data)?.snapshot.pages["guide/intro"]).toBeDefined();
  });

  it("reports a missing branch and a missing subfolder", async () => {
    expect(await sync({ branch: "nope" })).toMatchObject({ status: "error", error: expect.stringContaining("does not exist") });
    await put("index.md", "# Home\n\nBack again with content.");
    await put("docs/inner.md", "# Inner\n\nInside a subfolder.");
    commit("restore", "2026-03-02T10:00:00Z");
    expect(await sync({ subfolder: "missing" })).toMatchObject({ status: "error", error: expect.stringContaining("missing") });
  });

  it("serves only the subfolder when one is configured, and rebuilds when the setting changes", async () => {
    const result = await sync({ subfolder: "docs" });
    expect(result).toMatchObject({ status: "updated", pages: 1 });
    const loaded = loadSnapshot(data)!;
    expect(loaded.snapshot.pages["inner"]?.title).toBe("Inner");
    expect(loaded.contentRoot.endsWith(join("repo", "docs"))).toBe(true);
    expect(await readFile(join(loaded.contentRoot, "inner.md"), "utf8")).toContain("Inside");
  });

  it("keeps only the current and the previous snapshot on disk", async () => {
    await sync({}, true);
    await sync({ subfolder: "docs" }, true);
    expect(readdirSync(join(data, "snapshots")).length).toBeLessThanOrEqual(2);
  });

  it("refuses unsafe addresses before running git", async () => {
    expect(await sync({ url: "file:///etc", allowFile: false })).toMatchObject({ status: "error", error: expect.stringContaining("not allowed") });
    expect(await sync({ url: "--upload-pack=touch /tmp/pwned" })).toMatchObject({ status: "error" });
    expect(await sync({ branch: "--upload-pack=x" })).toMatchObject({ status: "error", error: expect.stringContaining("branch") });
    expect(await sync({ subfolder: "../../etc" })).toMatchObject({ status: "error" });
  });

  it("does not put the token in the recorded error", async () => {
    const result = await syncOnce({ repo: config({ url: "https://127.0.0.1:1/a/b.git", token: "ghp_supersecrettoken123", allowPrivate: true }), dataDir: data, trigger: "test" });
    expect(result.status).toBe("error");
    expect(JSON.stringify(readState(data))).not.toContain("supersecrettoken");
  });
});

describe("private hosts", () => {
  it("blocks addresses on private networks unless allowed", async () => {
    const parsed = parseRepoUrl("https://192.168.1.10/a/b.git");
    if (!parsed.ok) throw new Error(parsed.error);
    await expect(assertPublicHost(parsed.repo, false)).rejects.toThrow(/private/);
    await expect(assertPublicHost(parsed.repo, true)).resolves.toBeUndefined();
    const metadata = parseRepoUrl("https://169.254.169.254/a/b");
    if (!metadata.ok) throw new Error(metadata.error);
    await expect(assertPublicHost(metadata.repo, false)).rejects.toThrow(/private/);
  });
});
