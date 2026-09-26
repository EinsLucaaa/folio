import { randomBytes, timingSafeEqual } from "node:crypto";

import { z } from "zod";

import { cleanSubfolder, createRunner, remoteHead, validBranch } from "@/lib/git/git";
import { parseRepoUrl } from "@/lib/git/repo-url";
import { env, isConfigured, parseEnv, withConfigOverride, writeConfigFile } from "@/lib/env";
import { repoConfigFromEnv, requestSync } from "@/lib/sync/service";

const optional = z.string().trim().max(500).optional().transform((value) => value || undefined);

export const setupSchema = z.object({
  token: z.string().max(200),
  repo: z.object({
    url: z.string().trim().min(1).max(500),
    branch: z.string().trim().max(200).default("main"),
    subfolder: z.string().trim().max(300).default(""),
    auth: z.enum(["none", "token", "ssh"]),
    tokenUser: optional,
    token: optional,
    deployKey: z.string().max(20_000).optional().transform((value) => value?.trim() || undefined),
  }),
  sync: z.object({
    intervalMinutes: z.number().int().min(0).max(1440),
    webhook: z.boolean(),
    webhookSecret: z.string().trim().min(16).max(200).optional().or(z.literal("").transform(() => undefined)),
  }),
  appUrl: z.url().max(300),
  behindProxy: z.boolean(),
  github: z.object({ clientId: optional, clientSecret: optional, admins: optional }),
});
export type SetupPayload = z.infer<typeof setupSchema>;

/** The one-time code that proves you can read the server's log, so a fresh instance cannot be claimed by a stranger. */
export function setupToken(): string {
  const globalWithToken = globalThis as unknown as { folioSetupToken?: string };
  return env.SETUP_TOKEN ?? (globalWithToken.folioSetupToken ??= randomBytes(9).toString("base64url"));
}

export function tokenMatches(given: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(setupToken());
  return a.length === b.length && timingSafeEqual(a, b);
}

const put = (target: Record<string, string>, key: string, value: string | boolean | number | undefined): void => {
  if (value !== undefined && value !== "") target[key] = String(value);
};

/** Turns the wizard's answers into the same settings the environment variables would give. Secrets are generated here. */
export function toConfig(payload: SetupPayload): Record<string, string> {
  const { repo, sync, github: g } = payload;
  const config: Record<string, string> = {};
  put(config, "REPO_URL", repo.url);
  put(config, "REPO_BRANCH", repo.branch || "main");
  put(config, "REPO_SUBFOLDER", cleanSubfolder(repo.subfolder) ?? repo.subfolder);
  if (repo.auth === "token") { put(config, "REPO_TOKEN", repo.token); put(config, "REPO_TOKEN_USER", repo.tokenUser); }
  if (repo.auth === "ssh") put(config, "REPO_DEPLOY_KEY", repo.deployKey);
  put(config, "SYNC_INTERVAL_MINUTES", sync.intervalMinutes);
  if (sync.webhook) put(config, "SYNC_SECRET", sync.webhookSecret ?? randomBytes(24).toString("base64url"));
  put(config, "NEXT_PUBLIC_APP_URL", payload.appUrl.replace(/\/+$/, ""));
  put(config, "TRUST_PROXY", payload.behindProxy);
  if (g.clientId && g.clientSecret) {
    put(config, "GITHUB_CLIENT_ID", g.clientId);
    put(config, "GITHUB_CLIENT_SECRET", g.clientSecret);
    put(config, "ADMIN_GITHUB_USERS", g.admins);
  }
  config.BETTER_AUTH_SECRET = randomBytes(32).toString("base64");
  return config;
}

/** Checks the address and the credentials by asking the remote for the branch. Returns the commit it found. */
export async function probeRepo(config: Record<string, string>): Promise<{ ok: true; message: string } | { ok: false; message: string }> {
  const timeout = new Promise<{ ok: false; message: string }>((resolve) => setTimeout(() => resolve({ ok: false, message: "Timed out after 30 seconds. Check the address and that the server is reachable from here." }), 30_000).unref());
  const attempt = withConfigOverride(config, async () => {
    try {
      const cfg = repoConfigFromEnv();
      if (!cfg) return { ok: false as const, message: "Enter the repository address." };
      const parsed = parseRepoUrl(cfg.url, { allowFile: cfg.allowFile });
      if (!parsed.ok) return { ok: false as const, message: parsed.error };
      if (!validBranch(cfg.branch)) return { ok: false as const, message: "The branch name is not valid." };
      if (cleanSubfolder(cfg.subfolder) === null) return { ok: false as const, message: "The subfolder is not valid. Use a path like docs or content/en." };
      const runner = await createRunner(cfg, `${env.DATA_DIR}/work`);
      try {
        const head = await remoteHead(runner, cfg);
        return { ok: true as const, message: `Found the branch ${cfg.branch} at ${head.slice(0, 7)}.` };
      } finally {
        await runner.cleanup();
      }
    } catch (error) {
      return { ok: false as const, message: error instanceof Error ? error.message : "Could not reach the repository." };
    }
  });
  return Promise.race([timeout, attempt]);
}

export type SetupResult = { ok: true } | { ok: false; status: number; message: string };

export function checkSetupRequest(raw: unknown): { ok: true; payload: SetupPayload } | { ok: false; status: number; message: string } {
  if (isConfigured()) return { ok: false, status: 404, message: "Folio is already set up." };
  const parsed = setupSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, status: 400, message: z.prettifyError(parsed.error) };
  if (!tokenMatches(parsed.data.token)) return { ok: false, status: 403, message: "The setup code is wrong. It is printed in the server log." };
  return { ok: true, payload: parsed.data };
}

/** Saves the settings and starts the first sync. The repository is checked first, so a typo never gets saved. */
export async function finishSetup(payload: SetupPayload): Promise<SetupResult> {
  const config = toConfig(payload);
  try { parseEnv({ ...config }); } catch (error) { return { ok: false, status: 400, message: error instanceof Error ? error.message : "Invalid settings." }; }
  const probe = await probeRepo(config);
  if (!probe.ok) return { ok: false, status: 422, message: probe.message };
  writeConfigFile(config);
  void requestSync("setup");
  return { ok: true };
}
