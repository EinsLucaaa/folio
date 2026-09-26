import Link from "next/link";

/** The Folio mark: a page in front of a second page, drawn without a tile in the accent colour. */
export function Mark({ className = "h-5 w-auto", color = "var(--brand)" }: { className?: string; color?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none" stroke={color} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
      <rect x="7" y="3" width="13" height="16" rx="2.5" />
      <path d="M4 7.5V19a2 2 0 0 0 2 2h10" opacity=".55" />
      <path d="M11 8.5h5M11 12.5h5" />
    </svg>
  );
}

/** Folio's own brand, used on the setup, admin and error screens. */
export function Brand({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="flex shrink-0 items-center gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="Folio">
      <Mark className="h-[22px] w-[22px]" />
      <span className="text-[15px] font-semibold tracking-[-0.03em]">Folio</span>
    </Link>
  );
}
