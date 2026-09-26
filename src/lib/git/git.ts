import { execFile } from "node:child_process";
import { chmod, mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { assertPublicHost, parseRepoUrl, type RepoUrl } from "@/lib/git/repo-url";

export interface RepoConfig {
  url: string;
  branch: string;
  subfolder: string;
  token?: string;
  tokenUser?: string;
  deployKey?: string;
  depth: number;
  allowPrivate: boolean;
  /** Only tests and development may use file:// remotes. */
  allowFile: boolean;
}

export class GitError extends Error {}

const BRANCH = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,199}$/;

/** A branch name that cannot be mistaken for an option and has no path tricks. */
export function validBranch(branch: string): boolean {
  return BRANCH.test(branch) && !branch.includes("..") && !branch.endsWith("/") && !branch.endsWith(".lock");
}

/** A folder inside the repository: no absolute path, no `..`, no odd characters. Empty means the root. */
export function cleanSubfolder(input: string): string | null {
  const value = input.trim().replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
  if (!value) return "";
  const parts = value.split("/");
  if (parts.some((part) => !part || part === "." || part === ".." || !/^[A-Za-z0-9._ @+-]+$/.test(part))) return null;
  return parts.join("/");
}

export function parseConfig(cfg: RepoConfig): RepoUrl {
  const parsed = parseRepoUrl(cfg.url, { allowFile: cfg.allowFile });
  if (!parsed.ok) throw new GitError(parsed.error);
  if (!validBranch(cfg.branch)) throw new GitError("The branch name is not valid.");
  if (cleanSubfolder(cfg.subfolder) === null) throw new GitError("The subfolder is not valid.");
  return parsed.repo;
}

/** Removes secrets and shortens git's message so it is safe to store and show. */
export function scrub(message: string, secrets: (string | undefined)[]): string {
  let out = message;
  for (const secret of secrets) {
    if (!secret) continue;
    out = out.split(secret).join("***");
    out = out.split(Buffer.from(secret).toString("base64")).join("***");
  }
  out = out.replace(/(https?:\/\/)[^\s/@]+@/g, "$1***@").replace(/-----BEGIN [\s\S]*?-----END [A-Z ]+-----/g, "***");
  return out.trim().slice(0, 600);
}

type RunOptions = { cwd?: string; timeoutMs?: number; env: Record<string, string | undefined> };

function run(args: string[], options: RunOptions, secrets: (string | undefined)[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile("git", args, { cwd: options.cwd, env: options.env as NodeJS.ProcessEnv, timeout: options.timeoutMs ?? 120_000, maxBuffer: 64 * 1024 * 1024, killSignal: "SIGKILL" }, (error, stdout, stderr) => {
      if (!error) return resolve(stdout);
      const timedOut = (error as NodeJS.ErrnoException & { killed?: boolean }).killed;
      const detail = scrub(String(stderr || error.message).split("\n").filter((line) => line.trim() && !line.startsWith("hint:")).slice(-3).join(" "), secrets);
      reject(new GitError(timedOut ? "Git took too long and was stopped." : detail || "Git failed."));
    });
  });
}

/**
 * The environment for one git call. It carries the credentials for this call only: a token goes in as an HTTP header
 * through git's config environment (so it never shows up in a process list or a URL), a deploy key is written to a
 * temporary file with mode 600. User and system git configuration are ignored, and hooks, submodules and every
 * protocol except https and ssh (and file in tests) are off.
 */
export async function gitEnvironment(cfg: RepoConfig, workDir: string): Promise<{ env: Record<string, string | undefined>; cleanup: () => Promise<void> }> {
  const env: Record<string, string | undefined> = {
    PATH: process.env.PATH ?? "/usr/local/bin:/usr/bin:/bin",
    HOME: workDir,
    LC_ALL: "C",
    GIT_TERMINAL_PROMPT: "0",
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_SYSTEM: "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_ALLOW_PROTOCOL: cfg.allowFile ? "https:ssh:file" : "https:ssh",
    GIT_ASKPASS: "echo",
    GIT_LFS_SKIP_SMUDGE: "1",
  };
  const settings: [string, string][] = [["core.hooksPath", "/dev/null"], ["http.followRedirects", "false"], ["protocol.version", "2"], ["submodule.recurse", "false"], ["core.fsmonitor", "false"]];
  if (cfg.token) settings.push(["http.extraHeader", `Authorization: Basic ${Buffer.from(`${cfg.tokenUser || "x-access-token"}:${cfg.token}`).toString("base64")}`]);
  env.GIT_CONFIG_COUNT = String(settings.length);
  settings.forEach(([key, value], index) => { env[`GIT_CONFIG_KEY_${index}`] = key; env[`GIT_CONFIG_VALUE_${index}`] = value; });

  let keyFile: string | null = null;
  if (cfg.deployKey) {
    await mkdir(workDir, { recursive: true });
    keyFile = join(workDir, `deploy-key-${process.pid}-${Date.now()}`);
    const key = cfg.deployKey.replace(/\\n/g, "\n").trim();
    await writeFile(keyFile, `${key}\n`, { mode: 0o600 });
    await chmod(keyFile, 0o600);
    const known = join(workDir, "known_hosts");
    env.GIT_SSH_COMMAND = `ssh -i ${keyFile} -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=accept-new -o UserKnownHostsFile=${known} -o ConnectTimeout=20`;
  } else {
    env.GIT_SSH_COMMAND = "ssh -o BatchMode=yes -o StrictHostKeyChecking=accept-new -o ConnectTimeout=20";
  }
  return { env, cleanup: async () => { if (keyFile) await rm(keyFile, { force: true }); } };
}

export interface Runner {
  git: (args: string[], cwd?: string, timeoutMs?: number) => Promise<string>;
  repo: RepoUrl;
  cleanup: () => Promise<void>;
}

/** Validates the configuration and prepares a runner that talks to the remote with the configured credentials. */
export async function createRunner(cfg: RepoConfig, workDir: string): Promise<Runner> {
  const repo = parseConfig(cfg);
  await assertPublicHost(repo, cfg.allowPrivate);
  const { env, cleanup } = await gitEnvironment(cfg, workDir);
  const secrets = [cfg.token, cfg.deployKey];
  return { repo, cleanup, git: (args, cwd, timeoutMs) => run(args, { cwd, timeoutMs, env }, secrets) };
}

/** Asks the remote for the tip of the branch without downloading anything. Returns the commit hash. */
export async function remoteHead(runner: Runner, cfg: RepoConfig): Promise<string> {
  const out = await runner.git(["ls-remote", "--heads", "--", runner.repo.url, `refs/heads/${cfg.branch}`], undefined, 30_000);
  const line = out.split("\n").find((entry) => entry.endsWith(`refs/heads/${cfg.branch}`));
  const hash = line?.split(/\s+/)[0];
  if (!hash || !/^[0-9a-f]{40,64}$/.test(hash)) throw new GitError(`The branch “${cfg.branch}” does not exist in this repository.`);
  return hash;
}
