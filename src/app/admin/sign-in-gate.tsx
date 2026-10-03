import { Brand } from "@/components/brand";
import { SignInButtons } from "@/components/sign-in-buttons";
import { signInMethods } from "@/lib/auth";

/** Shown to visitors who are not signed in. Whether they are an admin is decided after they come back. */
export function SignInGate() {
  return (
    <main className="flex min-h-dvh flex-col bg-background">
      <header className="flex h-14 items-center border-b bg-toolbar px-4"><Brand /></header>
      <section className="grid flex-1 place-items-center p-6">
        <div className="w-full max-w-sm text-center">
          <h1 className="text-xl font-semibold tracking-tight">Admin</h1>
          <p className="mt-2 text-sm text-muted-foreground">Sign in to continue.</p>
          <SignInButtons methods={signInMethods()} next="/admin" />
        </div>
      </section>
    </main>
  );
}
