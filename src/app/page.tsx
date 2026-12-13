"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  Banknote,
  Bot,
  Building2,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  Fingerprint,
  Landmark,
  Lock,
  Menu,
  ReceiptText,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import DebitCard from "@/components/banking/debit-card";
import { Wordmark } from "@/components/brand/logo";
import LanguageSwitcher from "@/components/i18n/language-switcher";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/components/i18n/language-provider";
import { cn } from "@/lib/utils";

const fadeUp = {
  hidden: { opacity: 0, y: 26 },
  show: { opacity: 1, y: 0 },
};

function Section({
  eyebrow,
  title,
  description,
  children,
  className,
  id,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
  id?: string;
}) {
  const { t } = useI18n();
  return (
    <section id={id} className={cn("container-page py-16 sm:py-24", className)}>
      <motion.div
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, margin: "-80px" }}
        transition={{ duration: 0.55 }}
        variants={fadeUp}
        className="mb-10 max-w-2xl"
      >
        {eyebrow && (
          <span className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-emerald/25 bg-emerald/8 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-mint">
            <Sparkles className="h-3 w-3" /> {t(eyebrow)}
          </span>
        )}
        <h2 className="font-display text-3xl font-bold leading-tight tracking-tight text-white sm:text-4xl">
          {t(title)}
        </h2>
        {description && <p className="mt-3 text-[15px] leading-relaxed text-white/90">{t(description)}</p>}
      </motion.div>
      {children}
    </section>
  );
}

const services = [
  { icon: Send, title: "Send Money", body: "Instant wallet transfers with a reference number and a printable receipt for every payment." },
  { icon: Landmark, title: "Bank Transfers", body: "Send to 19 Pakistani banks through connected transfer adapters." },
  { icon: CreditCard, title: "Debit Cards", body: "Virtual and physical cards with a 3D flip view, limits, freeze controls and permissions." },
  { icon: ReceiptText, title: "Bills & Top-ups", body: "Electricity, gas, internet and mobile top-ups for IESCO, LESCO, K-Electric, PTCL, Jazz and more." },
  { icon: Wallet, title: "Smart Wallet", body: "One PKR wallet with an IBAN, available balance, pending holds and monthly analytics." },
  { icon: Bot, title: "AI Banking Assistant", body: "Ask about your balance, fees or spending. It reads your data and never moves money." },
];

const securityFeatures = [
  { icon: Lock, title: "Refresh token rotation", body: "Short lived access tokens, rotating refresh tokens and reuse detection on every session." },
  { icon: Fingerprint, title: "Two-factor and PIN", body: "Optional 2FA, one-time codes for large transfers and a 4-digit transaction PIN." },
  { icon: ShieldCheck, title: "Double-entry ledger", body: "Every movement posts balanced debit and credit journal lines. Balances always reconcile." },
  { icon: Zap, title: "Idempotent transfers", body: "Idempotency keys, atomic transactions and conditional balance updates stop duplicate debits." },
];

const whyRaqami = [
  "Built on a double-entry ledger, not a mock balance field",
  "Integer paisa arithmetic for PKR, no floating point money",
  "Clear status on every bank or biller integration",
  "Executive admin panel for KYC, cards and transaction monitoring",
  "Privacy-first AI assistant that cannot authorise payments",
  "Responsive from 320px phones to wide desktop screens",
];

const faqs = [
  {
    q: "How do I open an account?",
    a: "Create an account with your name, email, mobile number and a transaction PIN. Your wallet opens at a zero balance and becomes usable after your first deposit or incoming transfer.",
  },
  {
    q: "Are the card numbers visible?",
    a: "No. Cards show only the last four digits. The full card number and CVV are never stored or displayed.",
  },
  {
    q: "How do bank transfers work?",
    a: "Bank adapters execute transfers against the internal ledger. Where no authorised bank API is connected, the transfer is marked as pending or unavailable instead of being shown as a completed bank payment.",
  },
  {
    q: "How do I add money?",
    a: "Open Add money and complete a card deposit with the connected payment provider. Your balance updates only after the provider confirms the payment by webhook.",
  },
  {
    q: "Can the AI assistant send money?",
    a: "No. The assistant can read your account summary and explain procedures, but it has no transfer tool. You always confirm financial actions yourself with your PIN and, for large amounts, a one-time code.",
  },
];

export default function LandingPage() {
  const { t } = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const navLinks = [
    { label: "Services", href: "#services" },
    { label: "Cards", href: "#cards" },
    { label: "Security", href: "#security" },
    { label: "AI Assistant", href: "#ai" },
    { label: "FAQ", href: "#faq" },
  ];

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-ink text-white">
      {/* Ambient background */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-40 -top-48 h-[520px] w-[520px] rounded-full bg-emerald/12 blur-[120px]" />
        <div className="absolute right-[-10%] top-40 h-[420px] w-[420px] rounded-full bg-mint/8 blur-[130px]" />
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-emerald/40 to-transparent" />
      </div>
      <div className="relative z-10">
      {/* Navbar */}
      <header className="sticky top-0 z-50 border-b border-white/6 bg-ink/80 backdrop-blur-xl">
        <div className="container-page flex h-[72px] items-center justify-between gap-4">
          <Wordmark />
          <nav className="hidden items-center gap-1 lg:flex">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="rounded-lg px-3 py-2 text-[13px] font-medium text-white/91 transition hover:bg-white/5 hover:text-white"
              >
                {t(link.label)}
              </a>
            ))}
          </nav>
          <div className="hidden items-center gap-2 sm:flex">
            <LanguageSwitcher compact />
            <Button asChild variant="ghost" size="sm">
              <Link href="/login">{t("Sign in")}</Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/register">
                {t("Get started")} <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
          <button
            className="rounded-lg p-2 text-white/94 lg:hidden"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Toggle menu"
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
        {menuOpen && (
          <div className="border-t border-white/6 bg-ink-2 lg:hidden">
            <div className="container-page flex flex-col gap-1 py-3">
              {navLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMenuOpen(false)}
                  className="rounded-lg px-3 py-2.5 text-sm text-white/94 hover:bg-white/5"
                >
                  {t(link.label)}
                </a>
              ))}
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Button asChild variant="secondary" size="sm">
                  <Link href="/login">{t("Sign in")}</Link>
                </Button>
                <Button asChild size="sm">
                  <Link href="/register">{t("Get started")}</Link>
                </Button>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Hero */}
      <section className="relative">
        <div className="container-page grid items-center gap-12 pb-16 pt-14 sm:pt-20 lg:grid-cols-[1.05fr_0.95fr] lg:pb-24">
          <motion.div initial="hidden" animate="show" transition={{ duration: 0.7 }} variants={fadeUp}>
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald/25 bg-emerald/8 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-mint">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald" />
              {t("Pakistani digital banking")}
            </span>
            <h1 className="mt-6 font-display text-[2.6rem] font-bold leading-[1.04] tracking-tight sm:text-6xl">
              {t("Banking made")}
              <br />
              <span className="text-gradient">{t("smarter.")}</span>
            </h1>
            <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-white/91 sm:text-base">
              {t(
                "A premium wallet, premium cards and transfers to major Pakistani banks. Built on a double-entry ledger, protected by rotating sessions and a transaction PIN."
              )}
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button asChild size="lg">
                <Link href="/register">
                  {t("Get started")} <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <a href="#services">
                  {t("Explore features")} <ArrowUpRight className="h-4 w-4" />
                </a>
              </Button>
            </div>
            <div className="mt-9 grid max-w-md grid-cols-3 gap-3 border-t border-white/8 pt-6">
              {[
                ["19", "Banks in directory"],
                ["24/7", "Account access"],
                ["100%", "Ledger balanced"],
              ].map(([value, label]) => (
                <div key={label}>
                  <p className="font-display text-xl font-bold text-white">{value}</p>
                  <p className="mt-0.5 text-[11px] leading-tight text-white/86">{t(label)}</p>
                </div>
              ))}
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.15 }}
            className="relative mx-auto w-full max-w-[440px]"
          >
            <div className="absolute -inset-6 -z-10 rounded-[36px] bg-emerald/10 blur-3xl" />
            <div className="animate-float-slow">
              <DebitCard
                holderName="AYESHA KHAN"
                maskedNumber="•••• •••• •••• 5678"
                expiryMonth={11}
                expiryYear={2029}
                tier="PLATINUM"
              />
            </div>
            <div className="mt-5 space-y-3 rounded-2xl border border-white/8 bg-ink-2/80 p-4 backdrop-blur">
              <div className="flex items-center justify-between text-xs">
                <span className="text-white/88">{t("Ledger status")}</span>
                <span className="font-semibold text-mint">{t("Balanced")}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/8">
                <div className="h-full w-[68%] rounded-full bg-gradient-to-r from-emerald to-mint" />
              </div>
              <div className="flex items-center gap-2 text-[11px] text-white/88">
                <CheckCircle2 className="h-3.5 w-3.5 text-mint" />
                {t("Ledger-backed · every entry balanced")}
              </div>
            </div>
            <motion.div
              initial={{ opacity: 0, x: -14 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.7 }}
              className="absolute -left-2 -top-3 hidden rounded-xl border border-emerald/25 bg-ink-2/95 px-3 py-2 text-[11px] shadow-xl sm:block"
            >
              <p className="font-semibold text-mint">{t("Instant transfer")}</p>
              <p className="text-white/86">{t("Bank network")}</p>
            </motion.div>
            <motion.div
              initial={{ opacity: 0, x: 14 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.9 }}
              className="absolute -right-2 -top-6 hidden rounded-xl border border-white/10 bg-ink-2/95 px-3 py-2 text-[11px] shadow-xl sm:block"
            >
              <p className="font-semibold text-white">{t("Card frozen")}</p>
              <p className="text-white/86">{t("1-tap control")}</p>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* Bank marquee */}
      <div className="border-y border-white/6 bg-ink-2/40 py-4">
        <div className="flex overflow-hidden">
          <div className="animate-marquee flex shrink-0 items-center gap-8 pr-8">
            {[
              "HBL", "UBL", "MCB", "Meezan", "Bank Alfalah", "Allied", "Faysal", "NBP",
              "Standard Chartered", "Easypaisa", "JazzCash", "Askari", "BOP", "BankIslami",
              "HBL", "UBL", "MCB", "Meezan", "Bank Alfalah", "Allied", "Faysal", "NBP",
              "Standard Chartered", "Easypaisa", "JazzCash", "Askari", "BOP", "BankIslami",
            ].map((name, i) => (
              <span key={`${name}-${i}`} className="whitespace-nowrap text-[12px] font-medium uppercase tracking-[0.18em] text-white/84">
                {name}
              </span>
            ))}
          </div>
        </div>
      </div>

      <Section
        id="services"
        eyebrow="Banking services"
        title="Everything a modern wallet should do"
        description="One account for payments, cards, bills and insights. Each workflow is connected to the same ledger and audit trail."
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {services.map((s, i) => (
            <motion.div
              key={s.title}
              initial="hidden"
              whileInView="show"
              viewport={{ once: true }}
              transition={{ duration: 0.45, delay: i * 0.05 }}
              variants={fadeUp}
              className="group relative overflow-hidden rounded-2xl border border-white/8 bg-ink-2/60 p-5 transition hover:border-emerald/30 hover:bg-ink-2"
            >
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-emerald/20 bg-emerald/10 text-mint">
                <s.icon className="h-5 w-5" />
              </div>
              <h3 className="text-[15px] font-semibold text-white">{t(s.title)}</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-white/89">{t(s.body)}</p>
              <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-emerald/30 to-transparent opacity-0 transition group-hover:opacity-100" />
            </motion.div>
          ))}
        </div>
      </Section>

      {/* Transfers */}
      <section className="border-y border-white/6 bg-gradient-to-b from-ink-2/50 to-ink">
        <div className="container-page grid items-center gap-12 py-16 sm:py-24 lg:grid-cols-2">
          <motion.div initial="hidden" whileInView="show" viewport={{ once: true }} transition={{ duration: 0.5 }} variants={fadeUp}>
            <span className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-emerald/25 bg-emerald/8 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-mint">
              <Send className="h-3 w-3" /> {t("Money transfers")}
            </span>
            <h2 className="font-display text-3xl font-bold leading-tight tracking-tight text-white sm:text-4xl">
              {t("Send to major Pakistani banks")}
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-white/90">
              {t(
                "Wallet to wallet, bank to wallet or mobile wallet. Add beneficiaries, set a purpose, confirm with your PIN, and receive an instant reference with a full receipt."
              )}
            </p>
            <ul className="mt-6 space-y-3">
              {[
                "19 banks and 2 mobile wallets in the directory",
                "Idempotency keys prevent duplicate transfers",
                "One-time code required from PKR 50,000",
                "Balanced journal entries for every movement",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-sm text-white/92">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-mint" /> {t(item)}
                </li>
              ))}
            </ul>
            <Button asChild className="mt-7" variant="outline">
              <Link href="/register">
                {t("Try a transfer")} <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="surface rounded-2xl p-5"
          >
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-white">{t("Transfer to bank")}</p>
                              <span className="rounded-full border border-emerald/25 bg-emerald/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-mint">
                {t("Bank transfer")}
              </span>
            </div>
            <div className="mt-4 space-y-3">
              <div className="rounded-xl border border-white/8 bg-ink px-3.5 py-3">
                <p className="text-[10px] uppercase tracking-wide text-white/85">{t("Beneficiary bank")}</p>
                <div className="mt-1 flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-md border border-emerald/25 bg-emerald/10 text-[10px] font-bold text-mint">
                    MB
                  </span>
                  <p className="text-sm text-white">Meezan Bank</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-white/8 bg-ink px-3.5 py-3">
                  <p className="text-[10px] uppercase tracking-wide text-white/85">{t("Account title")}</p>
                  <p className="mt-1 truncate text-sm text-white">Imran Properties</p>
                </div>
                <div className="rounded-xl border border-white/8 bg-ink px-3.5 py-3">
                  <p className="text-[10px] uppercase tracking-wide text-white/85">{t("Amount")}</p>
                  <p className="mt-1 text-sm text-white">PKR 45,000.00</p>
                </div>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-emerald/20 bg-emerald/6 px-3.5 py-3 text-xs">
                <span className="text-white/90">{t("Transfer fee")}</span>
                <span className="font-semibold text-mint">PKR 25.00</span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-emerald px-3.5 py-3">
                <span className="text-xs font-semibold text-white">{t("Confirm with PIN")}</span>
                <span className="font-mono text-sm tracking-[0.4em] text-white">••••</span>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Cards */}
      <Section
        id="cards"
        eyebrow="RAQAMI debit cards"
        title="A card that feels as good as it looks"
        description="Apply for a virtual or physical card, flip it in 3D, freeze it in one tap and set limits that fit your life."
      >
        <div className="grid items-center gap-10 lg:grid-cols-[1fr_1fr]">
          <div className="grid gap-4 sm:grid-cols-2">
            {[
              { icon: CreditCard, title: "Virtual in minutes", body: "Start with a virtual card, then upgrade to a physical card." },
              { icon: Lock, title: "Freeze instantly", body: "Stop all card activity without cancelling the card." },
              { icon: Building2, title: "Tap to pay", body: "Control contactless, online and international permissions." },
              { icon: Smartphone, title: "Live card history", body: "See merchant transactions beside every wallet entry." },
            ].map((f) => (
              <div key={f.title} className="rounded-2xl border border-white/8 bg-ink-2/50 p-4">
                <f.icon className="h-5 w-5 text-mint" />
                <p className="mt-3 text-sm font-semibold text-white">{t(f.title)}</p>
                <p className="mt-1 text-xs leading-relaxed text-white/88">{t(f.body)}</p>
              </div>
            ))}
          </div>
          <div className="relative">
            <div className="absolute -inset-4 -z-10 rounded-3xl bg-emerald/8 blur-2xl" />
            <DebitCard
              holderName="AYESHA KHAN"
              maskedNumber="•••• •••• •••• 5678"
              expiryMonth={11}
              expiryYear={2029}
              tier="PLATINUM"
            />
            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              {["Submitted", "Under review", "Approved"].map((step, i) => (
                <div key={step} className="rounded-lg border border-white/8 bg-ink-2/60 px-2 py-2">
                  <p className={cn("text-[10px] font-semibold", i === 0 ? "text-mint" : "text-white/86")}>
                    {t("Step")} {i + 1}
                  </p>
                  <p className="mt-0.5 text-[10px] text-white/89">{t(step)}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Section>

      {/* Security */}
      <section id="security" className="border-y border-white/6 bg-ink-2/40">
        <div className="container-page py-16 sm:py-24">
          <div className="mb-10 max-w-2xl">
            <span className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-emerald/25 bg-emerald/8 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-mint">
              <ShieldCheck className="h-3 w-3" /> {t("Security first")}
            </span>
            <h2 className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
              {t("Bank-grade controls, visibly built in")}
            </h2>
            <p className="mt-3 text-[15px] text-white/90">
              {t("Every control below is implemented in the application, not just described on a marketing page.")}
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {securityFeatures.map((f, i) => (
              <motion.div
                key={f.title}
                initial="hidden"
                whileInView="show"
                viewport={{ once: true }}
                transition={{ delay: i * 0.06 }}
                variants={fadeUp}
                className="rounded-2xl border border-white/8 bg-ink-2/70 p-5"
              >
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-emerald/10 text-mint">
                  <f.icon className="h-5 w-5" />
                </div>
                <p className="text-sm font-semibold text-white">{t(f.title)}</p>
                <p className="mt-1.5 text-xs leading-relaxed text-white/88">{t(f.body)}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* AI */}
      <section id="ai" className="container-page py-16 sm:py-24">
        <div className="relative overflow-hidden rounded-3xl border border-emerald/20 bg-gradient-to-br from-emerald/10 via-ink-2 to-ink p-6 sm:p-10">
          <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-emerald/15 blur-3xl" />
          <div className="grid items-center gap-10 lg:grid-cols-2">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald/50 bg-emerald px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-white">
                <Bot className="h-3 w-3" /> {t("RAQAMI AI Assistant")}
              </span>
              <h2 className="mt-4 font-display text-3xl font-bold leading-tight text-white sm:text-4xl">
                {t("A banker in your pocket, on every page")}
              </h2>
              <p className="mt-3 text-[15px] leading-relaxed text-white/91">
                {t(
                  "The assistant reads your wallet summary and explains what you see: balances, transaction statuses, fees, card applications and spending. It has no ability to authorise or execute a payment."
                )}
              </p>
              <div className="mt-6 flex flex-wrap gap-2">
                {["Check my balance", "Explain this fee", "Help me apply for a card", "Summarise my spending"].map((s) => (
                  <span key={s} className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] text-white/91">
                    {t(s)}
                  </span>
                ))}
              </div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-ink/70 p-4 backdrop-blur">
              <div className="flex items-center gap-2 border-b border-white/8 pb-3">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald/15 text-mint">
                  <Sparkles className="h-3.5 w-3.5" />
                </span>
                <p className="text-xs font-semibold text-white">{t("RAQAMI AI Assistant")}</p>
                <span className="ml-auto h-1.5 w-1.5 rounded-full bg-emerald" />
              </div>
              <div className="space-y-2.5 pt-3">
                <div className="ml-auto w-fit max-w-[80%] rounded-2xl rounded-br-sm bg-emerald px-3 py-2 text-[12px] text-white">
                  {t("How much did I spend this month?")}
                </div>
                <div className="w-fit max-w-[88%] rounded-2xl rounded-bl-sm border border-white/8 bg-white/5 px-3 py-2 text-[12px] leading-relaxed text-white/96">
                  {t(
                    "You received PKR 285,000.00 and spent PKR 62,114.00 across transfers, bills and card payments. Your largest category is transfers."
                  )}
                </div>
                <div className="ml-auto w-fit max-w-[80%] rounded-2xl rounded-br-sm bg-emerald px-3 py-2 text-[12px] text-white">
                  {t("Send PKR 10,000 to HBL")}
                </div>
                <div className="w-fit max-w-[88%] rounded-2xl rounded-bl-sm border border-emerald/20 bg-emerald/6 px-3 py-2 text-[12px] leading-relaxed text-mint/90">
                  {t("I cannot move money. Open Send Money, then confirm with your PIN — I will guide each step.")}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Why */}
      <Section
        eyebrow="Why choose Raqami"
        title="Engineering that a fintech reviewer can inspect"
        description="This is not a template with pretty charts. The money model, security model and honesty model are all in the code."
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {whyRaqami.map((item) => (
            <div key={item} className="flex items-start gap-3 rounded-xl border border-white/8 bg-ink-2/50 px-4 py-3.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-mint" />
              <p className="text-sm text-white/94">{t(item)}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* FAQ */}
      <section id="faq" className="border-t border-white/6 bg-ink-2/30">
        <div className="container-page grid gap-10 py-16 sm:py-24 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <span className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-emerald/25 bg-emerald/8 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-mint">
              {t("FAQ")}
            </span>
            <h2 className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
              {t("Honest answers")}
            </h2>
            <p className="mt-3 text-sm text-white/89">
              {t("Clear answers about accounts, cards and payments.")}
            </p>
            <Button asChild variant="outline" className="mt-6">
              <Link href="/register">
                {t("Create an account")} <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
          <div className="space-y-2.5">
            {faqs.map((faq, i) => (
              <div key={faq.q} className="overflow-hidden rounded-xl border border-white/8 bg-ink-2/60">
                <button
                  onClick={() => setOpenFaq(openFaq === i ? null : i)}
                  className="flex w-full items-center justify-between gap-4 px-4 py-4 text-left"
                  aria-expanded={openFaq === i}
                >
                  <span className="text-sm font-medium text-white">{t(faq.q)}</span>
                  <ChevronDown
                    className={cn("h-4 w-4 shrink-0 text-white/86 transition-transform", openFaq === i && "rotate-180 text-mint")}
                  />
                </button>
                {openFaq === i && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} className="overflow-hidden">
                    <p className="px-4 pb-4 text-[13px] leading-relaxed text-white/89">{t(faq.a)}</p>
                  </motion.div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="container-page py-16 sm:py-20">
        <div className="relative overflow-hidden rounded-3xl border border-emerald/25 bg-gradient-to-r from-emerald/15 via-ink-2 to-ink p-8 text-center sm:p-14">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(23,230,154,0.16),transparent_60%)]" />
          <div className="relative">
            <Banknote className="mx-auto h-9 w-9 text-mint" />
            <h2 className="mt-4 font-display text-3xl font-bold text-white sm:text-4xl">{t("Open your wallet today")}</h2>
            <p className="mx-auto mt-3 max-w-lg text-sm text-white/90">
              {t("No card required. Create a wallet with a zero balance and add money when you are ready.")}
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Button asChild size="lg">
                <Link href="/register">
                  {t("Get started")} <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button asChild variant="secondary" size="lg">
                <Link href="/login">{t("Sign in")}</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/6 bg-ink-2/40">
        <div className="container-page grid gap-8 py-12 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <Wordmark />
            <p className="mt-4 max-w-xs text-xs leading-relaxed text-white/86">
              {t(
                "RAQAMI is a digital banking and payments platform for Pakistan. Bank and biller connections show their live status inside the app."
              )}
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-white/91">{t("Product")}</p>
            <ul className="mt-3 space-y-2 text-[13px] text-white/88">
              <li><a href="#services" className="hover:text-mint">{t("Services")}</a></li>
              <li><a href="#cards" className="hover:text-mint">{t("Debit cards")}</a></li>
              <li><a href="#security" className="hover:text-mint">{t("Security")}</a></li>
              <li><a href="#ai" className="hover:text-mint">{t("AI assistant")}</a></li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-white/91">{t("Get started")}</p>
            <ul className="mt-3 space-y-2 text-[13px] text-white/88">
              <li><Link href="/register" className="hover:text-mint">{t("Create account")}</Link></li>
              <li><Link href="/login" className="hover:text-mint">{t("Sign in")}</Link></li>
              <li><Link href="/forgot-password" className="hover:text-mint">{t("Reset password")}</Link></li>
              <li><Link href="/admin" className="hover:text-mint">{t("Admin panel")}</Link></li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-white/91">{t("Contact")}</p>
            <ul className="mt-3 space-y-2 text-[13px] text-white/88">
              <li>support@raqami.pk</li>
              <li>+92 21 111 727 264</li>
              <li>Karachi · Lahore · Islamabad</li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/6">
          <div className="container-page flex flex-col items-center justify-between gap-2 py-5 text-[11px] text-white/84 sm:flex-row">
            <p>© {new Date().getFullYear()} RAQAMI. {t("Banking made smarter.")}</p>
            <p>{t("Payments are confirmed by the connected provider before your balance changes.")}</p>
          </div>
        </div>
      </footer>
      </div>
    </div>
  );
}
