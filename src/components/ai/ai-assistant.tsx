"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Loader2, Send, Sparkles, X } from "lucide-react";
import { api } from "@/lib/api-client";
import { useI18n } from "@/components/i18n/language-provider";
import { cn } from "@/lib/utils";

type Msg = { role: "user" | "assistant"; content: string };

const DEFAULT_SUGGESTIONS = [
  "What is my current balance?",
  "Show my recent transactions",
  "How do I send money to HBL?",
  "What are the transfer fees?",
];

const PUBLIC_FAQ: Array<{ match: RegExp; answer: string }> = [
  {
    match: /(fee|charge|cost)/i,
    answer:
      "RAQAMI wallet transfers are free. Bank transfers cost PKR 25.00. Mobile wallet and bill payments are free. Transfers of PKR 50,000 or more need a one-time code.",
  },
  {
    match: /(card|debit|visa|mastercard)/i,
    answer:
      "Open My Cards to apply for a virtual or physical card. Applications move through Submitted, Under Review, Approved, Dispatched and Delivered.",
  },
  {
    match: /(transfer|send money|bank)/i,
    answer:
      "RAQAMI supports wallet-to-wallet, bank and mobile wallet transfers to 19 Pakistani banks plus Easypaisa and JazzCash. Sign in to start a transfer.",
  },
  {
    match: /(security|safe|secure|kyc)/i,
    answer:
      "RAQAMI uses JWT sessions with refresh token rotation, scrypt password hashing, OTP checks, audit logs and a double-entry ledger. KYC verification unlocks full limits.",
  },
];

const WELCOME: Msg = {
  role: "assistant",
  content:
    "I am the RAQAMI Assistant. I can explain your balance, transfers, cards and fees. Sign in to let me read your account data.",
};

export default function AiAssistant() {
  const { t, lang } = useI18n();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([WELCOME]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [suggestions, setSuggestions] = useState(DEFAULT_SUGGESTIONS);
  const [engine, setEngine] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("raqami-chat-v1");
      if (saved) {
        const parsed = JSON.parse(saved) as Msg[];
        if (Array.isArray(parsed) && parsed.length) setMessages(parsed.slice(-30));
      }
    } catch {
      /* ignore corrupt history */
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("raqami-chat-v1", JSON.stringify(messages.slice(-30)));
    } catch {
      /* storage full or blocked */
    }
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);

  async function send(text: string) {
    const question = text.trim();
    if (!question || busy) return;
    const next: Msg[] = [...messages, { role: "user", content: question }];
    setMessages(next);
    setInput("");
    setBusy(true);

    try {
      const data = await api.post<{ reply: string; engine: string; suggestions: string[] }>(
        "/api/ai/chat",
        { lang, messages: next.slice(-10).map(({ role, content }) => ({ role, content })) }
      );
      setMessages([...next, { role: "assistant", content: data.reply }]);
      setEngine(data.engine);
      if (data.suggestions?.length) setSuggestions(data.suggestions.slice(0, 4));
    } catch {
      const faq = PUBLIC_FAQ.find((f) => f.match.test(question));
      setMessages([
        ...next,
        {
          role: "assistant",
          content: t(
            faq?.answer ??
              "Please sign in so I can read your balance, transactions and cards. I can then answer questions about your own account."
          ),
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="fixed bottom-[4.75rem] right-4 z-[70] flex h-[min(540px,70vh)] w-[min(370px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-white/10 bg-ink-2/97 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.9)] backdrop-blur-xl sm:right-6"
            role="dialog"
            aria-label="RAQAMI Assistant"
          >
            <div className="flex items-center gap-2.5 border-b border-white/8 px-4 py-3">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-emerald/25 text-mint">
                <Sparkles className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold text-white">{t("RAQAMI Assistant")}</p>
                <p className="text-[10px] text-white/86">
                  {engine === "openai" ? t("Online") : t("Account help · cannot move money")}
                </p>
              </div>
              <button
                onClick={() => setOpen(false)}
                className="rounded-lg p-1.5 text-white/89 transition hover:bg-white/10 hover:text-white"
                aria-label={t("Close assistant")}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
              {messages.map((m, i) => (
                <div key={i} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
                  <div
                    className={cn(
                      "max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed",
                      m.role === "user"
                        ? "rounded-br-sm bg-emerald text-white"
                        : "rounded-bl-sm border border-white/8 bg-white/5 text-white/96"
                    )}
                  >
                    {m.content === WELCOME.content ? t(WELCOME.content) : m.content}
                  </div>
                </div>
              ))}
              {busy && (
                <div className="flex items-center gap-2 text-[11px] text-white/85">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> {t("Checking your account…")}
                </div>
              )}
            </div>

            <div className="border-t border-white/8 px-3 pb-2 pt-2">
              <div className="mb-2 flex gap-1.5 overflow-x-auto no-scrollbar">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    onClick={() => send(s)}
                    className="shrink-0 rounded-full border border-white/10 px-2.5 py-1 text-[10px] text-white/90 transition hover:border-emerald/35 hover:text-mint"
                  >
                    {t(s)}
                  </button>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  send(input);
                }}
                className="flex items-center gap-2"
              >
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={t("Ask about your account")}
                  aria-label={t("Message the assistant")}
                  className="h-10 min-w-0 flex-1 rounded-xl border border-white/10 bg-ink/60 px-3 text-[13px] text-white placeholder:text-white/84 outline-none focus:border-emerald/50"
                />
                <button
                  type="submit"
                  disabled={!input.trim() || busy}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald text-white transition disabled:opacity-40"
                  aria-label={t("Send message")}
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <button
        onClick={() => setOpen((v) => !v)}
        className="fixed bottom-4 right-4 z-[70] flex h-11 w-11 items-center justify-center rounded-full border border-emerald/35 bg-ink-2/90 text-mint shadow-[0_10px_30px_-12px_rgba(0,0,0,0.8)] backdrop-blur transition hover:border-emerald/60 hover:text-soft sm:bottom-6 sm:right-6"
        aria-label={open ? t("Close RAQAMI Assistant") : t("Open RAQAMI Assistant")}
      >
        {open ? <X className="h-4 w-4" /> : <Sparkles className="h-[17px] w-[17px]" />}
      </button>
    </>
  );
}
