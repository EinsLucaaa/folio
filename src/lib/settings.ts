import { z } from "zod";

import { getViewer } from "@/lib/auth";
import { env, oidcConfigured, parseEnv, readConfigFile, writeConfigFile } from "@/lib/env";
import { probeRepo, setupSchema, toConfig, type SetupPayload } from "@/lib/setup";
import { requestSync } from "@/lib/sync/service";

/** Settings that an environment variable pins: the config file cannot change them, so the admin page says so. */
const MANAGED = ["REPO_URL", "REPO_BRANCH", "REPO_SUBFOLDER", "REPO_TOKEN", "REPO_TOKEN_USER", "REPO_DEPLOY_KEY", "SYNC_INTERVAL_MINUTES", "SYNC_SECRET", "NEXT_PUBLIC_APP_URL", "TRUST_PROXY", "GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET", "ADMIN_GITHUB_USERS", "OIDC_ISSUER", "OIDC_CLIENT_ID", "OIDC_CLIENT_SECRET", "REQUIRE_LOGIN", "ADMIN_USERS", "ADMIN_GROUPS"];

export interface SettingsForm {
  repoUrl: string; branch: string; subfolder: string; auth: "none" | "token" | "ssh"; tokenUser: string;
  intervalMinutes: number; webhook: boolean;
  appUrl: string; behindProxy: boolean; githubClientId: string; githubAdmins: string;
}

/** The running settings as wizard answers. Secrets stay on the server: the form only learns whether they exist. */
export function currentSettings(): { form: SettingsForm; keep: { token: boolean; deployKey: boolean; webhook: boolean; github: boolean }; pinned: string[] } {
  return {
    form: {
      repoUrl: env.REPO_URL ?? "", branch: env.REPO_BRANCH, subfolder: env.REPO_SUBFOLDER, auth: env.REPO_DEPLOY_KEY ? "ssh" : env.REPO_TOKEN ? "token" : "none", tokenUser: env.REPO_TOKEN_USER,
      intervalMinutes: env.SYNC_INTERVAL_MINUTES, webhook: Boolean(env.SYNC_SECRET),
      appUrl: env.NEXT_PUBLIC_APP_URL, behindProxy: env.TRUST_PROXY, githubClientId: env.GITHUB_CLIENT_ID ?? "", githubAdmins: env.ADMIN_GITHUB_USERS,
    },
    keep: { token: Boolean(env.REPO_TOKEN), deployKey: Boolean(env.REPO_DEPLOY_KEY), webhook: Boolean(env.SYNC_SECRET), github: Boolean(env.GITHUB_CLIENT_SECRET) },
    pinned: MANAGED.filter((key) => Boolean(process.env[key])),
  };
}

export type SettingsCheck = { ok: true; payload: SetupPayload } | { ok: false; status: number; message: string };

/** Only administrators may change settings. Secrets the form left empty keep their current value. */
export async function checkSettingsRequest(raw: unknown): Promise<SettingsCheck> {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) return { ok: false, status: 403, message: "Only administrators can change settings." };
  const parsed = setupSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, status: 400, message: z.prettifyError(parsed.error) };
  const payload = parsed.data;
  const { repo, sync, github } = payload;
  if (repo.auth === "token" && !repo.token) repo.token = env.REPO_TOKEN;
  if (repo.auth === "ssh" && !repo.deployKey) repo.deployKey = env.REPO_DEPLOY_KEY;
  if (sync.webhook && !sync.webhookSecret) sync.webhookSecret = env.SYNC_SECRET;
  if (!github.clientSecret && github.clientId) github.clientSecret = env.GITHUB_CLIENT_SECRET;
  // Without a way to sign in nobody could reach this page again. An OpenID Connect provider set in the environment counts.
  const hasGithub = Boolean(github.clientId && github.clientSecret);
  if (!hasGithub && !oidcConfigured()) return { ok: false, status: 400, message: "Keep sign in configured. Without it nobody could open the admin area again." };
  if (hasGithub && !github.admins?.trim() && !env.ADMIN_USERS && !env.ADMIN_GROUPS) return { ok: false, status: 400, message: "Name at least one administrator." };
  if (repo.auth === "token" && !repo.token) return { ok: false, status: 400, message: "Enter an access token, or choose no authentication." };
  if (repo.auth === "ssh" && !repo.deployKey) return { ok: false, status: 400, message: "Paste the private deploy key, or choose another authentication." };
  return { ok: true, payload };
}

export async function testSettings(payload: SetupPayload) {
  return probeRepo(toConfig(payload));
}

export async function saveSettings(payload: SetupPayload): Promise<{ ok: true } | { ok: false; status: number; message: string }> {
  const config = toConfig(payload);
  // Keep the generated secret and settings the wizard does not ask for: a new secret would sign everyone out.
  const file = readConfigFile() ?? {};
  for (const key of Object.keys(file)) if (!(key in config) && !MANAGED.includes(key) && key !== "BETTER_AUTH_SECRET") config[key] = file[key] as string;
  if (file.BETTER_AUTH_SECRET) config.BETTER_AUTH_SECRET = file.BETTER_AUTH_SECRET;
  try { parseEnv({ ...config }); } catch (error) { return { ok: false, status: 400, message: error instanceof Error ? error.message : "Invalid settings." }; }
  const probe = await probeRepo(config);
  if (!probe.ok) return { ok: false, status: 422, message: probe.message };
  writeConfigFile(config);
  void requestSync("settings", { force: true });
  return { ok: true };
}
