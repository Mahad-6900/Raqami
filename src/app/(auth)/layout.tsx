import Link from "next/link";
import DebitCard from "@/components/banking/debit-card";
import { Wordmark } from "@/components/brand/logo";
import { CheckCircle2, ShieldCheck } from "lucide-react";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-screen bg-ink text-white">
      <div className="relative z-10 grid min-h-screen lg:grid-cols-[1.05fr_0.95fr]">
        {/* Brand panel */}
        <div className="relative hidden overflow-hidden border-r border-white/6 bg-ink-2/40 p-10 lg:flex lg:flex-col lg:justify-between">
          <div aria-hidden className="pointer-events-none absolute inset-0">
            <div className="absolute -left-24 top-10 h-80 w-80 rounded-full bg-emerald/12 blur-[110px]" />
            <div className="absolute -right-16 bottom-0 h-72 w-72 rounded-full bg-mint/8 blur-[110px]" />
            <svg className="absolute inset-0 h-full w-full opacity-[0.15]" viewBox="0 0 600 800" fill="none">
              <path d="M-50 620 C 120 460, 240 720, 420 500 S 620 220, 700 320" stroke="#00C878" strokeWidth="1" />
              <path d="M-50 680 C 140 520, 260 760, 440 540 S 640 260, 720 360" stroke="#17E69A" strokeWidth="0.8" />
            </svg>
          </div>

          <Wordmark />

          <div className="relative max-w-md">
            <h2 className="font-display text-4xl font-bold leading-tight tracking-tight">
              Your money,
              <br />
              <span className="text-gradient">beautifully controlled.</span>
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-white/90">
              A premium Pakistani wallet with ledger accounting, rotating sessions and cards you can freeze in one tap.
            </p>
            <div className="mt-8 max-w-[340px]">
              <DebitCard
                holderName="RAQAMI MEMBER"
                maskedNumber="•••• •••• •••• 5678"
                expiryMonth={11}
                expiryYear={2029}
                tier="PLATINUM"
              />
            </div>
            <ul className="mt-8 space-y-2.5">
              {["Refresh token rotation on every session", "Every transfer posts a balanced journal entry", "Independent transaction PIN for payments"].map(
                (item) => (
                  <li key={item} className="flex items-start gap-2 text-xs text-white/89">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint" /> {item}
                  </li>
                )
              )}
            </ul>
          </div>

          <div className="relative flex items-center gap-2 text-[11px] text-white/85">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald" />
            Encrypted sessions · audited payments
          </div>
        </div>

        {/* Form panel */}
        <div className="flex flex-col">
          <div className="flex items-center justify-between px-5 py-5 sm:px-8 lg:hidden">
            <Wordmark />
            <Link href="/" className="text-xs text-white/89 hover:text-mint">
              Back to site
            </Link>
          </div>
          <div className="flex flex-1 items-center justify-center px-5 py-8 sm:px-8">
            <div className="w-full max-w-md">{children}</div>
          </div>
          <div className="border-t border-white/6 px-5 py-4 text-center text-[11px] text-white/84 sm:px-8">
            RAQAMI · Banking Made Smarter.
          </div>
        </div>
      </div>
    </div>
  );
}
