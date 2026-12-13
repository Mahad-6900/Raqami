"use client";

import { Languages } from "lucide-react";
import { LANGUAGES } from "@/lib/i18n";
import { useI18n } from "@/components/i18n/language-provider";
import { cn } from "@/lib/utils";

export default function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { lang, setLang } = useI18n();
  return (
    <div
      className={cn(
        "flex items-center gap-1 rounded-xl border border-white/10 bg-ink-2/70 p-1",
        compact && "rounded-lg"
      )}
      role="group"
      aria-label="Language"
    >
      {!compact && <Languages className="mx-1 h-3.5 w-3.5 text-white/86" aria-hidden />}
      {LANGUAGES.map((item) => (
        <button
          key={item.code}
          type="button"
          onClick={() => setLang(item.code)}
          aria-pressed={lang === item.code}
          className={cn(
            "rounded-lg px-2 py-1 text-[11px] font-semibold transition",
            lang === item.code
              ? "bg-emerald text-white"
              : "text-white/90 hover:bg-white/8 hover:text-white"
          )}
        >
          {item.code === "ur" ? "اردو" : "EN"}
        </button>
      ))}
    </div>
  );
}
