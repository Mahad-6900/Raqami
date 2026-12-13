import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * Original RAQAMI brand mark.
 *
 * A geometric letter R built from a solid stem, a rounded bowl and a forward
 * diagonal leg that also reads as a payment arrow. Emerald on dark surfaces.
 */
export function LogoMark({ className, size = 34 }: { className?: string; size?: number }) {
  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center rounded-xl border border-emerald/35 bg-gradient-to-br from-emerald/18 to-emerald/6 shadow-[0_0_18px_-6px_rgba(0,200,120,0.55)]",
        className
      )}
      style={{ height: size, width: size }}
      aria-hidden
    >
      <svg viewBox="0 0 64 64" width={size * 0.62} height={size * 0.62} fill="none">
        <defs>
          <linearGradient id="raqami-stem" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#34F5A3" />
            <stop offset="100%" stopColor="#00C878" />
          </linearGradient>
        </defs>
        {/* Stem */}
        <rect x="16" y="12" width="9" height="40" rx="4.5" fill="url(#raqami-stem)" />
        {/* Bowl */}
        <path d="M25 12 H38 C46 12 50 17 50 23 C50 29 46 34 38 34 H25 Z" fill="#00C878" />
        {/* Forward leg / payment arrow */}
        <path d="M30 34 L46 52" stroke="#17E69A" strokeWidth="9" strokeLinecap="round" />
        {/* Accent dot */}
        <circle cx="50" cy="16" r="3.2" fill="#34F5A3" />
      </svg>
    </span>
  );
}

/** Navbar lockup: original mark, RAQAMI name beside it, tagline below the name. */
export function Wordmark({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link href={href} className={cn("group flex items-center gap-2.5", className)}>
      <LogoMark className="transition-transform duration-300 group-hover:-rotate-3" />
      <span className="flex flex-col leading-none">
        <span className="font-display text-[17px] font-bold tracking-[0.24em] text-white">RAQAMI</span>
        <span className="mt-1 text-[8.5px] uppercase tracking-[0.22em] text-emerald/90">
          Banking Made Smarter
        </span>
      </span>
    </Link>
  );
}
