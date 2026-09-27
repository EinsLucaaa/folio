"use client";

import { XIcon } from "lucide-react";
import { type ComponentProps, useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { cn } from "@/lib/utils";

/** A documentation image that opens full size on click. Escape or clicking anywhere closes it again. */
export function ZoomableImage({ alt = "", className, ...rest }: ComponentProps<"img">) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [open]);

  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- documentation images come from the content repository and keep their own size */}
      <img
        alt={alt}
        className={cn(className, "cursor-zoom-in")}
        onClick={() => setOpen(true)}
        {...rest}
      />
      {open
        ? createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-label={alt || "Image"}
              onClick={() => setOpen(false)}
              className="fixed inset-0 z-50 grid cursor-zoom-out place-items-center bg-black/80 p-6 backdrop-blur-sm"
            >
              <button
                type="button"
                aria-label="Close"
                onClick={() => setOpen(false)}
                className="absolute right-4 top-4 grid size-9 place-items-center rounded-full bg-white/10 text-white outline-none transition-colors hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white/50"
              >
                <XIcon className="size-4.5" aria-hidden />
              </button>
              {/* eslint-disable-next-line @next/next/no-img-element -- same image, shown at full size in the overlay */}
              <img
                alt={alt}
                src={rest.src}
                className="max-h-[90vh] max-w-[90vw] cursor-default rounded-lg object-contain shadow-2xl"
                onClick={(event) => event.stopPropagation()}
              />
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
