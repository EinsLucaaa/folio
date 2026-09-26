"use client";

import { useEffect } from "react";

import { Brand } from "@/components/brand";
import { NotFoundTerminal } from "@/components/motion/not-found/terminal";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <main className="flex min-h-dvh flex-col bg-background">
      <header className="flex h-14 items-center border-b px-4"><Brand /></header>
      <section className="grid flex-1 place-items-center p-6">
        <NotFoundTerminal path="~/docs" command="folio render" error="error: something went wrong" code="500" title="Something went wrong." description="The page could not be shown. Try again in a moment." homeHref="/" homeLabel="Back to the docs" browseLabel="Try again" onBrowse={reset} />
      </section>
    </main>
  );
}
