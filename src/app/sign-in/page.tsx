import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { Brand } from "@/components/brand";
import { SignInButtons } from "@/components/sign-in-buttons";
import { safeNext } from "@/lib/access";
import { getViewer, signInMethods } from "@/lib/auth";
import { authEnabled, env } from "@/lib/env";

export const metadata: Metadata = { title: "Sign in", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  const viewer = await getViewer();
  if (viewer?.isAllowed) redirect(next);
  if (viewer) redirect("/forbidden");
  const methods = authEnabled() ? signInMethods() : [];
  return (
    <main className="flex min-h-dvh flex-col bg-background">
      <header className="flex h-14 items-center border-b bg-toolbar px-4"><Brand /></header>
      <section className="grid flex-1 place-items-center p-6">
        <div className="w-full max-w-sm text-center">
          <h1 className="text-xl font-semibold tracking-tight">Sign in</h1>
          <p className="mt-2 text-sm text-muted-foreground">{env.REQUIRE_LOGIN ? "These docs are private. Sign in to read them." : "Sign in to continue."}</p>
          {methods.length > 0 ? <SignInButtons methods={methods} next={next} /> : <p className="mt-6 text-sm text-muted-foreground">No sign-in provider is configured.</p>}
        </div>
      </section>
    </main>
  );
}
