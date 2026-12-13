"use client";

import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { useI18n } from "@/components/i18n/language-provider";
import { Badge, Skeleton, statusTone } from "@/components/ui/primitives";
import { cn, formatPKR, formatDateTime } from "@/lib/utils";

export type Tx = {
  id: string;
  reference: string;
  type: string;
  direction: string;
  status: string;
  amountMinor: string;
  feeMinor: string;
  currency: string;
  channel: string;
  counterpartyName: string | null;
  counterpartyAccount: string | null;
  counterpartyBank: string | null;
  description: string;
  failureReason: string | null;
  createdAt: string;
  completedAt: string | null;
};

export function PageHeader({
  title,
  subtitle,
  action,
  avatarUrl,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  avatarUrl?: string | null;
}) {
  const { t } = useI18n();
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        {avatarUrl && (
          <img
            src={avatarUrl}
            alt={t("Your profile picture")}
            className="h-11 w-11 shrink-0 rounded-full border border-emerald/25 object-cover"
          />
        )}
        <div className="min-w-0">
          <h1 className="truncate font-display text-2xl font-bold tracking-tight text-white sm:text-[28px]">{title}</h1>
          {subtitle && <p className="mt-1 max-w-2xl text-[13px] text-white/88">{subtitle}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = "default",
}: {
  label: string;
  value: string;
  hint?: string;
  icon?: React.ReactNode;
  tone?: "default" | "emerald" | "amber" | "red";
}) {
  const tones = {
    default: "border-white/8 bg-ink-2/60",
    emerald: "border-emerald/20 bg-emerald/6",
    amber: "border-emerald/25 bg-emerald/10",
    red: "border-emerald/25 bg-emerald/10",
  };
  return (
    <div className={cn("rounded-2xl border p-4 transition hover:border-white/15", tones[tone])}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-medium uppercase tracking-wider text-white/86">{label}</p>
        {icon && <span className="text-mint/70">{icon}</span>}
      </div>
      <p className="mt-2 font-display text-xl font-bold tracking-tight text-white sm:text-2xl">{value}</p>
      {hint && <p className="mt-1 text-[11px] text-white/85">{hint}</p>}
    </div>
  );
}

export function TxIcon({ direction, type }: { direction: string; type: string }) {
  const { t } = useI18n();
  const credit = direction === "CREDIT";
  return (
    <span
      className={cn(
        "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border",
        credit ? "border-emerald/25 bg-emerald/10 text-mint" : "border-white/10 bg-white/5 text-white/91"
      )}
    >
      {credit ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
      <span className="sr-only">{t(type)}</span>
    </span>
  );
}

export function TransactionList({
  transactions,
  emptyLabel = "No transactions yet.",
  showBalanceAfter,
}: {
  transactions: Tx[];
  emptyLabel?: string;
  showBalanceAfter?: boolean;
}) {
  const { t } = useI18n();
  if (!transactions.length) {
    return <p className="px-5 py-10 text-center text-sm text-white/86">{t(emptyLabel)}</p>;
  }
  return (
    <ul className="divide-y divide-white/5">
      {transactions.map((tx) => (
        <li key={tx.id} className="flex items-center gap-3 px-5 py-3.5 transition hover:bg-white/[0.02]">
          <TxIcon direction={tx.direction} type={tx.type} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium text-white">{tx.description}</p>
            <p className="truncate text-[11px] text-white/85">
              {tx.counterpartyName ?? "RAQAMI"}
              {tx.counterpartyBank ? ` · ${tx.counterpartyBank}` : ""} · {formatDateTime(tx.createdAt)}
            </p>
          </div>
          <div className="text-end">
            <p
              className={cn(
                "whitespace-nowrap text-[13px] font-semibold",
                tx.direction === "CREDIT" ? "text-mint" : "text-white"
              )}
            >
              {tx.direction === "CREDIT" ? "+" : "−"}
              {formatPKR(tx.amountMinor)}
            </p>
            <div className="mt-0.5 flex items-center justify-end gap-1.5">
              {tx.status !== "COMPLETED" && <Badge tone={statusTone(tx.status)}>{t(tx.status)}</Badge>}
              {tx.status === "COMPLETED" && (
                <span className="text-[10px] text-white/80">{showBalanceAfter ? tx.reference : tx.reference.slice(0, 14)}</span>
              )}
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-3 p-5">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="h-9 w-9 rounded-xl" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-3 w-1/3" />
            <Skeleton className="h-2.5 w-1/2" />
          </div>
          <Skeleton className="h-3 w-16" />
        </div>
      ))}
    </div>
  );
}

export function QuickAction({
  href,
  label,
  icon,
  description,
}: {
  href: string;
  label: string;
  icon: React.ReactNode;
  description?: string;
}) {
  return (
    <Link
      href={href}
      className="group flex flex-col items-start gap-3 rounded-2xl border border-white/8 bg-ink-2/60 p-4 transition hover:-translate-y-0.5 hover:border-emerald/30 hover:bg-ink-2"
    >
      <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald/20 bg-emerald/10 text-mint transition group-hover:bg-emerald/15">
        {icon}
      </span>
      <div>
        <p className="text-[13px] font-semibold text-white">{label}</p>
        {description && <p className="mt-0.5 text-[11px] leading-snug text-white/85">{description}</p>}
      </div>
    </Link>
  );
}
