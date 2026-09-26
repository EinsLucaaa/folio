import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { isConfigured } from "@/lib/env";

import { SetupWizard } from "./setup-wizard";

export const metadata: Metadata = { title: "Set up Folio", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function SetupPage() {
  if (isConfigured()) redirect("/");
  return <SetupWizard />;
}
