import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { authEnabled } from "@/lib/env";
import { getViewer } from "@/lib/auth";
import { currentSettings } from "@/lib/settings";

import { SetupWizard } from "../../setup/setup-wizard";

export const metadata: Metadata = { title: "Settings | Folio", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** The setup wizard again, filled in with the running settings. Secrets stay on the server: the form only learns that they exist. */
export default async function SettingsPage() {
  const preview = process.env.NODE_ENV !== "production" && process.env.FOLIO_DEV_ADMIN === "1";
  if (!authEnabled() && !preview) notFound();
  const viewer = await getViewer();
  if (!viewer?.isAdmin) notFound();
  const { form, keep, pinned } = currentSettings();
  return <SetupWizard mode="settings" keep={keep} pinned={pinned} initial={{ repoUrl: form.repoUrl, branch: form.branch, subfolder: form.subfolder, auth: form.auth, tokenUser: form.tokenUser, intervalMinutes: form.intervalMinutes, webhook: form.webhook, appUrl: form.appUrl, behindProxy: form.behindProxy, githubClientId: form.githubClientId, githubAdmins: form.githubAdmins }} />;
}
