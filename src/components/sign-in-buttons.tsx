"use client";

import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";

/** One button per configured provider. After sign in the browser goes to `next`, a same-site path. */
export function SignInButtons({ methods, next }: { methods: { id: string; label: string }[]; next: string }) {
  return (
    <div className="mt-6 flex flex-col gap-2">
      {methods.map((method, index) => (
        <Button key={method.id} variant={index === 0 ? "default" : "outline"} onClick={() => void authClient.signIn.social({ provider: method.id, callbackURL: next })}>
          Continue with {method.label}
        </Button>
      ))}
    </div>
  );
}

export function SignOutButton({ label = "Sign out" }: { label?: string }) {
  return (
    <Button className="mt-6" variant="outline" onClick={() => void authClient.signOut({ fetchOptions: { onSuccess: () => { window.location.assign("/sign-in"); } } })}>
      {label}
    </Button>
  );
}
