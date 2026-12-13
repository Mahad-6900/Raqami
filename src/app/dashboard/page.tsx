"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Banknote,
  Building2,
  CalendarClock,
  Copy,
  CreditCard,
  Eye,
  EyeOff,
  FileText,
  Gift,
  HandCoins,
  LifeBuoy,
  PieChart as PieChartIcon,
  PiggyBank,
  Plus,
  QrCode,
  ReceiptText,
  Send,
  Smartphone,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import DebitCard from "@/components/banking/debit-card";
import { useI18n } from "@/components/i18n/language-provider";
import {
  ListSkeleton,
  PageHeader,
  QuickAction,
  StatCard,
  TransactionList,
  type Tx,
} from "@/components/dashboard/widgets";
import { Card, CardHeader, Badge, EmptyState, Skeleton, statusTone } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { useApi } from "@/lib/use-api";
import { formatPKR, formatDateTime } from "@/lib/utils";

const CashFlowChart = dynamic(
  () => import("@/components/dashboard/charts").then((m) => m.CashFlowChart),
  { ssr: false, loading: () => <div className="h-60 skeleton rounded-xl" /> }
);

const SpendingSplitChart = dynamic(
  () => import("@/components/dashboard/charts").then((m) => m.SpendingSplitChart),
  { ssr: false, loading: () => <div className="h-56 skeleton rounded-xl" /> }
);

type DashboardData = {
  wallet: {
    accountNumber: string;
    iban: string;
    currency: string;
    balanceMinor: string;
    availableMinor: string;
    heldMinor: string;
    dailyLimitMinor: string;
    status: string;
  } | null;
  customer: {
    fullName: string;
    email: string;
    phone: string | null;
    kycStatus: string;
    emailVerified: boolean;
    city: string | null;
    avatarUrl: string | null;
  };
  cards: Array<{
    id: string;
    last4: string;
    tier: string;
    status: string;
    cardType: string;
    network: string;
    expiryMonth?: number;
    expiryYear?: number;
    holderName?: string;
  }>;
  activeCards: number;
  transactions: Tx[];
  pendingCount: number;
  notifications: Array<{ id: string; type: string; title: string; body: string; read: boolean; createdAt: string }>;
  analytics: {
    monthly: Array<{ month: string; label: string; income: number; expense: number }>;
    categories: Array<{ name: string; value: number }>;
    monthIncome: number;
    monthExpense: number;
  };
  demoData: boolean;
};

const quickActions = [
  { href: "/dashboard/transfer", label: "Send money", icon: <Send className="h-4 w-4" />, description: "Wallet, bank or wallet provider" },
  { href: "/dashboard/transfer?mode=request", label: "Receive money", icon: <Banknote className="h-4 w-4" />, description: "Share your account details" },
  { href: "/dashboard/transfer?mode=bank", label: "Bank transfer", icon: <Building2 className="h-4 w-4" />, description: "19 Pakistani banks" },
  { href: "/dashboard/transfer?mode=add", label: "Add money", icon: <Plus className="h-4 w-4" />, description: "Deposit to your wallet" },
  { href: "/dashboard/transfer?mode=withdraw", label: "Withdraw", icon: <ArrowUpRight className="h-4 w-4" />, description: "Move funds out of wallet" },
  { href: "/dashboard/bills", label: "Pay bills", icon: <ReceiptText className="h-4 w-4" />, description: "Utilities and internet" },
  { href: "/dashboard/bills?tab=topup", label: "Mobile top-up", icon: <Smartphone className="h-4 w-4" />, description: "Jazz, Zong, Ufone, Telenor" },
  { href: "/dashboard/qr", label: "QR scan & pay", icon: <QrCode className="h-4 w-4" />, description: "Pay a person or merchant" },
  { href: "/dashboard/cash", label: "Cash in / out", icon: <HandCoins className="h-4 w-4" />, description: "Find an agent and confirm" },
  { href: "/dashboard/savings", label: "Savings", icon: <PiggyBank className="h-4 w-4" />, description: "Goals with ledger entries" },
  { href: "/dashboard/rewards", label: "Rewards", icon: <Gift className="h-4 w-4" />, description: "Points and cashback" },
  { href: "/dashboard/scheduled", label: "Scheduled", icon: <CalendarClock className="h-4 w-4" />, description: "Future and recurring payments" },
  { href: "/dashboard/budget", label: "Budget", icon: <PieChartIcon className="h-4 w-4" />, description: "Spending insights" },
  { href: "/dashboard/support", label: "Support", icon: <LifeBuoy className="h-4 w-4" />, description: "Tickets and disputes" },
  { href: "/dashboard/cards", label: "My cards", icon: <CreditCard className="h-4 w-4" />, description: "Freeze, limits, permissions" },
  { href: "/dashboard/statements", label: "Statements", icon: <FileText className="h-4 w-4" />, description: "PDF print and CSV export" },
];

export default function DashboardPage() {
  const { t } = useI18n();
  const { data, loading, error } = useApi<DashboardData>("/api/dashboard", { pollMs: 45000 });
  const [showBalance, setShowBalance] = useState(true);

  const incomeMinor = useMemo(
    () => sumMinor((data?.transactions ?? []).filter((tx) => tx.direction === "CREDIT").map((tx) => tx.amountMinor)),
    [data]
  );
  const expenseMinor = useMemo(
    () => sumMinor((data?.transactions ?? []).filter((tx) => tx.direction === "DEBIT").map((tx) => tx.amountMinor)),
    [data]
  );

  function copy(value: string, label: string) {
    navigator.clipboard
      .writeText(value)
      .then(() => toast.success(`${label} ${t("copied")}`))
      .catch(() => toast.error(t("Could not copy")));
  }

  if (loading && !data) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-8 w-56" />
        <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
          <Skeleton className="h-56 rounded-2xl" />
          <Skeleton className="h-56 rounded-2xl" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <Card>
        <EmptyState
          title={t("Could not load your dashboard")}
          description={error ?? t("Try again in a moment.")}
          action={
            <Button variant="outline" onClick={() => location.reload()}>
              {t("Reload")}
            </Button>
          }
        />
      </Card>
    );
  }

  const wallet = data.wallet;
  const primaryCard = data.cards[0];
  const firstName = data.customer.fullName?.trim().split(/\s+/)[0] ?? "there";

  return (
    <div className="space-y-5">
      <PageHeader
        title={firstName}
        avatarUrl={data.customer.avatarUrl}
        subtitle={`${data.customer.kycStatus === "VERIFIED" ? t("Verified account") : t("KYC pending")} · ${wallet?.accountNumber ?? t("Wallet")} · ${data.customer.city ?? "Pakistan"}`}
        action={
          <div className="flex gap-2">
            <Button asChild variant="secondary" size="sm">
              <Link href="/dashboard/statements">
                <FileText className="h-3.5 w-3.5" /> {t("Statements")}
              </Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/dashboard/transfer">
                <Send className="h-3.5 w-3.5" /> {t("Send money")}
              </Link>
            </Button>
          </div>
        }
      />

      {(!data.customer.emailVerified || data.customer.kycStatus !== "VERIFIED") && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald/35 bg-emerald/15 px-4 py-3">
          <p className="text-xs text-white">
            {!data.customer.emailVerified
              ? t("Your email is not verified yet. Verify it to secure account recovery.")
              : t("Your KYC is under review. Some limits stay reduced until verification.")}
          </p>
          <Button asChild variant="outline" size="sm">
            <Link href="/dashboard/profile">{t("Complete now")}</Link>
          </Button>
        </div>
      )}

      {/* Wallet + card */}
      <div className="grid items-start gap-4 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="relative overflow-hidden rounded-2xl border border-emerald/20 bg-gradient-to-br from-emerald/12 via-ink-2 to-ink p-5 sm:p-6">
          <div className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-emerald/12 blur-3xl" />
          <div className="relative">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-white/88">{t("Total wallet balance")}</p>
                <div className="mt-1 flex items-center gap-2">
                  <p className="whitespace-nowrap font-display text-2xl font-bold tracking-tight text-white sm:text-[34px]">
                    {showBalance ? formatPKR(wallet?.balanceMinor ?? 0) : "PKR ••••••"}
                  </p>
                  <button
                    onClick={() => setShowBalance((v) => !v)}
                    className="rounded-lg p-1 text-white/86 hover:bg-white/10 hover:text-white"
                    aria-label={showBalance ? t("Hide balance") : t("Show balance")}
                  >
                    {showBalance ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
                <p className="mt-1 text-[11px] text-white/86">
                  {t("Available")} {showBalance ? formatPKR(wallet?.availableMinor ?? 0) : "PKR ••••••"} · {t("on hold")}{" "}
                  {formatPKR(wallet?.heldMinor ?? "0")}
                </p>
              </div>
              <Badge tone={statusTone(wallet?.status ?? "ACTIVE")}>{t(wallet?.status ?? "ACTIVE")}</Badge>
            </div>

            <div className="mt-5 grid gap-2 sm:grid-cols-2">
              <button
                onClick={() => copy(wallet?.accountNumber ?? "", t("Account number"))}
                className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-ink/40 px-3 py-2.5 text-start transition hover:border-emerald/30"
              >
                <div className="min-w-0">
                  <p className="text-[9px] uppercase tracking-wider text-white/85">{t("Account number")}</p>
                  <p className="truncate font-mono text-xs text-white">{wallet?.accountNumber}</p>
                </div>
                <Copy className="h-3.5 w-3.5 shrink-0 text-white/85" />
              </button>
              <button
                onClick={() => copy(wallet?.iban ?? "", "IBAN")}
                className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-ink/40 px-3 py-2.5 text-start transition hover:border-emerald/30"
              >
                <div className="min-w-0">
                  <p className="text-[9px] uppercase tracking-wider text-white/85">IBAN</p>
                  <p className="truncate font-mono text-xs text-white">{wallet?.iban}</p>
                </div>
                <Copy className="h-3.5 w-3.5 shrink-0 text-white/85" />
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px] text-white/86">
              <span className="rounded-full border border-white/10 px-2.5 py-1">
                <Wallet className="me-1 inline h-3 w-3 text-mint" /> {t("{count} active card(s)", { count: data.activeCards })}
              </span>
              <span className="rounded-full border border-white/10 px-2.5 py-1">
                {t("{count} pending transaction(s)", { count: data.pendingCount })}
              </span>
              <span className="rounded-full border border-white/10 px-2.5 py-1">
                {t("Daily limit")} {formatPKR(wallet?.dailyLimitMinor ?? 0, { compact: true })}
              </span>
            </div>
          </div>
        </div>

        <Card className="self-start p-4 lg:sticky lg:top-[88px]">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-[13px] font-semibold text-white">{t("Primary card")}</p>
            <Link href="/dashboard/cards" className="text-[11px] text-mint hover:underline">
              {t("Manage")}
            </Link>
          </div>
          {primaryCard ? (
            <>
              <div className="mx-auto max-w-[400px]">
                <DebitCard
                  holderName={(data.customer.fullName || "RAQAMI MEMBER").toUpperCase()}
                  maskedNumber={`•••• •••• •••• ${primaryCard.last4}`}
                  expiryMonth={primaryCard.expiryMonth ?? 11}
                  expiryYear={primaryCard.expiryYear ?? 2029}
                  tier={primaryCard.tier}
                  network={primaryCard.network}
                  status={primaryCard.status}
                  glow={false}
                />
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[10px] text-white/85">
                <span>{t("Full card number and CVV stay hidden.")}</span>
                <Badge tone={statusTone(primaryCard.status)}>{t(primaryCard.status)}</Badge>
              </div>
            </>
          ) : (
            <EmptyState
              icon={<CreditCard className="h-5 w-5" />}
              title={t("No cards yet")}
              description={t("Apply for a virtual or physical card.")}
              action={
                <Button asChild size="sm">
                  <Link href="/dashboard/cards">{t("Apply for a card")}</Link>
                </Button>
              }
            />
          )}
        </Card>
      </div>

      {/* Stats */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label={t("Income (6 months)")}
          value={formatPKR(incomeMinor)}
          hint={t("Completed credits only")}
          icon={<TrendingUp className="h-4 w-4" />}
          tone="emerald"
        />
        <StatCard
          label={t("Expenses (6 months)")}
          value={formatPKR(expenseMinor)}
          hint={t("Transfers, bills and card spends")}
          icon={<TrendingDown className="h-4 w-4" />}
        />
        <StatCard
          label={t("This month income")}
          value={formatPKR(data.analytics.monthIncome * 100)}
          hint={t("Credits received this month")}
          icon={<TrendingUp className="h-4 w-4" />}
        />
        <StatCard
          label={t("This month spend")}
          value={formatPKR(data.analytics.monthExpense * 100)}
          hint={t("Across all channels")}
          icon={<TrendingDown className="h-4 w-4" />}
          tone="amber"
        />
      </div>

      {/* Quick actions */}
      <Card className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <p className="text-[13px] font-semibold text-white">{t("Quick actions")}</p>
          <span className="text-[10px] text-white/84">{t("Every action is connected")}</span>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
          {quickActions.map((action) => (
            <QuickAction
              key={action.label}
              href={action.href}
              label={t(action.label)}
              description={t(action.description)}
              icon={action.icon}
            />
          ))}
        </div>
      </Card>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader
            title={t("Cash flow")}
            subtitle={t("Last 6 months, completed transactions (PKR)")}
            action={
              <div className="flex items-center gap-3 text-[10px]">
                <span className="flex items-center gap-1 text-white/88">
                  <span className="h-2 w-2 rounded-full bg-emerald" /> {t("Income")}
                </span>
                <span className="flex items-center gap-1 text-white/88">
                  <span className="h-2 w-2 rounded-full bg-white/30" /> {t("Expense")}
                </span>
              </div>
            }
          />
          <CashFlowChart data={data.analytics.monthly} />
        </Card>

        <Card>
          <CardHeader title={t("Spending split")} subtitle={t("By category, all time")} />
          <SpendingSplitChart data={data.analytics.categories} />
        </Card>
      </div>

      {/* Recent + notifications */}
      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <Card className="overflow-hidden">
          <CardHeader
            title={t("Recent transactions")}
            subtitle={t("Newest first")}
            action={
              <Link href="/dashboard/transactions" className="flex items-center gap-1 text-[11px] text-mint hover:underline">
                {t("View all")} <ArrowRight className="h-3 w-3" />
              </Link>
            }
          />
          <div className="mt-3">
            {loading ? <ListSkeleton /> : <TransactionList transactions={data.transactions} />}
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader
              title={t("Notifications")}
              subtitle={t("In-app updates")}
              action={
                <Link href="/dashboard/profile" className="text-[11px] text-mint hover:underline">
                  {t("Settings")}
                </Link>
              }
            />
            <div className="mt-3 divide-y divide-white/5">
              {data.notifications.length === 0 && (
                <p className="px-5 py-8 text-center text-xs text-white/85">{t("No notifications yet.")}</p>
              )}
              {data.notifications.slice(0, 4).map((n) => (
                <div key={n.id} className="px-5 py-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[12px] font-medium text-white">{n.title}</p>
                    <Badge tone={statusTone(n.type)}>{t(n.type)}</Badge>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-white/86">{n.body}</p>
                  <p className="mt-1 text-[10px] text-white/80">{formatDateTime(n.createdAt)}</p>
                </div>
              ))}
            </div>
          </Card>
          <div className="rounded-xl border border-emerald/20 bg-emerald/6 px-3.5 py-2.5 text-[11px] leading-relaxed text-soft/80">
            {t("Every movement posts a balanced journal entry. Payments appear here only after the provider confirms them.")}
          </div>
        </div>
      </div>
    </div>
  );
}

function sumMinor(values: string[]): string {
  return values.reduce((sum, v) => sum + BigInt(v), 0n).toString();
}
