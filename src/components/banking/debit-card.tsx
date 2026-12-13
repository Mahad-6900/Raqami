"use client";

import { useI18n } from "@/components/i18n/language-provider";
import { cn } from "@/lib/utils";

export type DebitCardProps = {
  holderName: string;
  maskedNumber: string;
  expiryMonth: number;
  expiryYear: number;
  tier?: string;
  network?: string;
  status?: string;
  flipped?: boolean;
  className?: string;
  glow?: boolean;
};

const tierRing: Record<string, string> = {
  CLASSIC: "from-emerald/25 to-transparent",
  GOLD: "from-soft/25 to-transparent",
  PLATINUM: "from-soft-2/20 to-transparent",
};

const tierAccent: Record<string, string> = {
  CLASSIC: "#17E69A",
  GOLD: "#A7F3D6",
  PLATINUM: "#D7E5DE",
};

/**
 * Card visual. The full card number and CVV are never stored or rendered: only
 * the last four digits and a placeholder CVV appear.
 */
export default function DebitCard({
  holderName,
  maskedNumber,
  expiryMonth,
  expiryYear,
  tier = "CLASSIC",
  network = "VISA",
  status = "ACTIVE",
  flipped = false,
  className,
  glow = true,
}: DebitCardProps) {
  const { t } = useI18n();
  const accent = tierAccent[tier] ?? tierAccent.CLASSIC;
  const expiry = `${String(expiryMonth).padStart(2, "0")}/${String(expiryYear).slice(-2)}`;

  return (
    <div
      className={cn("group relative w-full select-none [perspective:1600px]", className)}
      aria-label={`${tier.toLowerCase()} debit card ending ${maskedNumber.slice(-4)}`}
    >
      <div
        className={cn(
          "relative aspect-[1.586/1] w-full transition-transform duration-700 [transform-style:preserve-3d]",
          flipped && "[transform:rotateY(180deg)]",
          glow && "drop-shadow-[0_26px_50px_-20px_rgba(0,200,120,0.45)]"
        )}
      >
        {/* Front */}
        <div className="absolute inset-0 overflow-hidden rounded-2xl border border-white/10 [backface-visibility:hidden] card-sheen">
          <svg className="absolute inset-0 h-full w-full opacity-70" viewBox="0 0 400 252" fill="none" preserveAspectRatio="none">
            <path d="M-20 190 C 90 120, 150 230, 300 130 S 420 40, 460 90" stroke={accent} strokeOpacity="0.45" strokeWidth="1.4" />
            <path d="M-10 215 C 100 150, 170 250, 320 155 S 430 70, 470 115" stroke={accent} strokeOpacity="0.18" strokeWidth="1" />
            <circle cx="352" cy="44" r="74" stroke={accent} strokeOpacity="0.16" />
            <circle cx="352" cy="44" r="100" stroke={accent} strokeOpacity="0.08" />
            <path d="M0 0 L120 0 L40 252 L0 252 Z" fill={accent} fillOpacity="0.035" />
          </svg>

          <div className="relative flex h-full flex-col justify-between p-5 sm:p-6">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-emerald/40 bg-emerald/15">
                    <span className="h-3 w-3 rounded-sm bg-emerald" />
                  </span>
                  <span className="font-display text-[15px] font-bold tracking-[0.22em] text-white">RAQAMI</span>
                </div>
                <p className="mt-1 text-[9px] uppercase tracking-[0.3em] text-white/86">{t("Digital debit")}</p>
              </div>
              <div className="text-right">
                <p className="text-[10px] font-semibold uppercase tracking-[0.24em]" style={{ color: accent }}>
                  {tier}
                </p>
                <p className="mt-1 text-[10px] uppercase tracking-widest text-white/86">{network}</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {/* Chip */}
              <div className="relative h-8 w-11 overflow-hidden rounded-md bg-gradient-to-br from-[#d9c48a] via-[#f2e6bd] to-[#b79a5c]">
                <div className="absolute inset-0 grid grid-cols-2 grid-rows-3">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="border border-[#8a7440]/50" />
                  ))}
                </div>
              </div>
              <svg viewBox="0 0 24 24" className="h-5 w-5 text-white/88" fill="none" stroke="currentColor" strokeWidth="1.4">
                <path d="M5 12a10 10 0 0 1 0-.01M9 12a6 6 0 0 1 3-5.2M15 12a2 2 0 0 0-2-2" strokeLinecap="round" />
                <path d="M19.5 5.5a14 14 0 0 1 0 13M15.5 8a9 9 0 0 1 0 8" strokeLinecap="round" />
              </svg>
            </div>

            <div>
              <p className="font-mono text-[15px] tracking-[0.18em] text-white/100 sm:text-lg">{maskedNumber}</p>
              <div className="mt-3 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[8px] uppercase tracking-[0.24em] text-white/85">{t("Cardholder")}</p>
                  <p className="truncate text-[12px] font-medium uppercase tracking-wide text-white/100">{holderName}</p>
                </div>
                <div className="text-right">
                  <p className="text-[8px] uppercase tracking-[0.24em] text-white/85">{t("Valid thru")}</p>
                  <p className="font-mono text-[12px] text-white/100">{expiry}</p>
                </div>
                <div className="flex h-7 w-11 items-center justify-center rounded bg-white/90">
                  <span className="text-[9px] font-black italic tracking-tight text-[#1a1f71]">
                    {network === "MASTERCARD" ? "MC" : "VISA"}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {status !== "ACTIVE" && (
            <div className="absolute inset-0 flex items-center justify-center bg-ink/55 backdrop-blur-[2px]">
              <span className="rounded-full border border-white/20 bg-black/50 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-white/98">
                {status}
              </span>
            </div>
          )}
        </div>

        {/* Back */}
        <div className="absolute inset-0 overflow-hidden rounded-2xl border border-white/10 bg-[#0b100d] [backface-visibility:hidden] [transform:rotateY(180deg)]">
          <div className="h-[16%] w-full bg-gradient-to-r from-[#050706] via-[#1a231d] to-[#050706]" />
          <div className="px-5 pt-4">
            <div className="flex h-9 items-center justify-end rounded-sm bg-[repeating-linear-gradient(45deg,#e8efe9,#e8efe9_4px,#c9d3cc_4px,#c9d3cc_8px)] pr-3">
              <span className="text-[10px] font-semibold tracking-widest text-[#2a332d]">{t("Authorised signature")}</span>
            </div>
            <div className="mt-4 flex items-center justify-between gap-4">
              <div className="flex-1">
                <p className="text-[8px] uppercase tracking-[0.2em] text-white/85">{t("Customer support")}</p>
                <p className="mt-0.5 text-[11px] text-white/95">+92 21 111 727 264</p>
                <p className="text-[11px] text-white/95">support@raqami.pk</p>
              </div>
              <div>
                <p className="text-[8px] uppercase tracking-[0.2em] text-white/85">CVV</p>
                <div className="mt-1 flex h-7 w-12 items-center justify-center rounded-sm bg-white/85 text-[11px] font-semibold tracking-[0.2em] text-ink">
                  •••
                </div>
              </div>
            </div>
            <p className="mt-4 text-[8px] leading-relaxed text-white/84">
              {t("The full card number and CVV stay hidden. Tap the card to flip back.")}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
