import type { Metadata } from "next";

import { Brand } from "@/components/brand";
import { SignOutButton } from "@/components/sign-in-buttons";
import { getViewer } from "@/lib/auth";

export const metadata: Metadata = { title: "No access", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function ForbiddenPage() {
  const viewer = await getViewer();
  return (
    <main className="flex min-h-dvh flex-col bg-background">
      <header className="flex h-14 items-center border-b bg-toolbar px-4"><Brand /></header>
      <section className="grid flex-1 place-items-center p-6">
        <div className="w-full max-w-sm text-center">
          <h1 className="text-xl font-semibold tracking-tight">No access</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {viewer ? <>You are signed in as <span className="font-medium text-foreground">{viewer.login}</span>, but this account may not read these docs.</> : "You are not signed in."}
          </p>
          <SignOutButton label={viewer ? "Sign in with another account" : "Sign in"} />
        </div>
      </section>
    </main>
  );
}
