"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { isRtl, translate, type Language, type TranslationKey } from "@/lib/i18n";

type LanguageValue = {
  lang: Language;
  dir: "ltr" | "rtl";
  setLang: (lang: Language) => void;
  t: (key: TranslationKey | string, vars?: Record<string, string | number>) => string;
};

const LanguageContext = createContext<LanguageValue | null>(null);
const STORAGE_KEY = "raqami-language";
const COOKIE_KEY = "raqami_lang";

function applyDocumentLanguage(lang: Language) {
  const dir = isRtl(lang) ? "rtl" : "ltr";
  document.documentElement.lang = lang;
  document.documentElement.dir = "ltr";
  document.documentElement.dataset.lang = lang;
}

export function LanguageProvider({
  children,
  initialLang = "en",
}: {
  children: React.ReactNode;
  initialLang?: Language;
}) {
  const [lang, setLangState] = useState<Language>(initialLang);
  const initial = useRef(initialLang);

  // The cookie is read on the server, so the first paint already has the right
  // direction. localStorage is a one-time fallback for older sessions. Do not
  // put `lang` in this dependency list: that would fight the writer effect.
  useEffect(() => {
    let saved: Language | null = null;
    try {
      const value = window.localStorage.getItem(STORAGE_KEY);
      if (value === "en" || value === "ur") saved = value;
    } catch {
      /* storage may be blocked */
    }
    if (saved && saved !== initial.current) {
      applyDocumentLanguage(saved);
      setLangState(saved);
    }
  }, []);

  useEffect(() => {
    applyDocumentLanguage(lang);
    try {
      window.localStorage.setItem(STORAGE_KEY, lang);
      document.cookie = `${COOKIE_KEY}=${lang}; path=/; max-age=31536000; samesite=lax`;
    } catch {
      /* storage may be blocked */
    }
  }, [lang]);

  const setLang = useCallback((next: Language) => {
    if (next === lang) return;
    // Update the document before React renders so the direction and font do
    // not wait for a second paint.
    applyDocumentLanguage(next);
    setLangState(next);
  }, [lang]);

  const t = useCallback(
    (key: TranslationKey | string, vars?: Record<string, string | number>) => translate(lang, key, vars),
    [lang]
  );

  const value = useMemo(
    () => ({ lang, dir: isRtl(lang) ? ("rtl" as const) : ("ltr" as const), setLang, t }),
    [lang, setLang, t]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useI18n() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error("useI18n must be used inside LanguageProvider.");
  return context;
}
