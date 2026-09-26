import type { Metadata } from "next";

import { SiteFrame } from "@/components/site/frame";
import data from "@/generated/licenses.json";
import { loadSnapshot } from "@/lib/sync/store";

import { LicenseList } from "./license-list";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Open source licenses", description: "Every npm package Folio ships, with its license and author." };

export default function LicensesPage() {
  return (
    <SiteFrame snapshot={loadSnapshot()?.snapshot ?? null}>
      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        <h1 className="text-3xl font-semibold tracking-tight">Open source licenses</h1>
        <p className="mt-3 max-w-2xl text-[15px] leading-7 text-muted-foreground">Folio stands on the work of many people. These are all {data.total} npm packages in the production build, with their license and author. Folio itself is MIT licensed.</p>
        <LicenseList groups={data.groups} />
      </main>
    </SiteFrame>
  );
}
