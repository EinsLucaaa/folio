"use client";

import { Dialog } from "@base-ui/react/dialog";
import { MenuIcon, XIcon } from "lucide-react";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";

/** The sidebar as a drawer on small screens. It closes when the page changes. */
export function MobileNav({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [state, setState] = useState<{ open: boolean; at: string }>({ open: false, at: pathname });
  // Close when the route changes, without an effect: the state remembers where it was opened.
  const open = state.open && state.at === pathname;
  return (
    <Dialog.Root open={open} onOpenChange={(next) => setState({ open: next, at: pathname })}>
      <Dialog.Trigger render={<Button variant="ghost" size="icon-sm" className="lg:hidden" aria-label="Open the navigation" />}><MenuIcon /></Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/40 transition-opacity duration-150 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <Dialog.Popup className="fixed inset-y-0 left-0 z-50 flex w-[19rem] max-w-[85vw] flex-col border-r bg-background p-4 shadow-2xl outline-none transition-transform duration-200 data-[ending-style]:-translate-x-full data-[starting-style]:-translate-x-full">
          <Dialog.Title className="sr-only">Navigation</Dialog.Title>
          <Dialog.Close render={<Button variant="ghost" size="icon-sm" className="absolute right-3 top-3" aria-label="Close the navigation" />}><XIcon /></Dialog.Close>
          <div className="mt-6 min-h-0 flex-1 overflow-y-auto overscroll-contain pb-6">{children}</div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
