"use client";

import { useState } from "react";
import { Download, FileText, Printer, TrendingUp } from "lucide-react";
import { toast } from "sonner";
import { useI18n } from "@/components/i18n/language-provider";
import { PageHeader, TxIcon } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Card, CardHeader, Skeleton } from "@/components/ui/primitives";
import { useApi } from "@/lib/use-api";
import { formatDateTime, formatPKR } from "@/lib/utils";

type Tx = {
  id: string;
  reference: string;
  description: string;
  direction: string;
  type: string;
  status: string;
  amountMinor: string;
  createdAt: string;
};

type StatementResponse = {
  transactions: Tx[];
  pagination: { total: number };
  summary: { inflowMinor: string; outflowMinor: string };
};

type ProfileResponse = {
  wallet: { accountNumber: string; iban: string; balanceMinor: string } | null;
  user: { fullName: string; email: string };
};

export default function StatementsPage() {
  const { t } = useI18n();
  const today = new Date().toISOString().slice(0, 10);
  const firstOfYear = `${new Date().getFullYear()}-01-01`;
  const [from, setFrom] = useState(firstOfYear);
  const [to, setTo] = useState(today);

  const { data, loading } = useApi<StatementResponse>(
    `/api/transactions?from=${from}&to=${to}&pageSize=50&status=ALL`
  );
  const { data: profile } = useApi<ProfileResponse>("/api/profile");
  const { data: rates } = useApi<{ rates: Array<{ pair: string; rate: number; updatedAt: string }> }>("/api/rates");

  function exportCsv() {
    window.location.href = `/api/transactions/export?from=${from}&to=${to}`;
    toast.success(t("CSV download started"));
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("Statements & exports")}
        subtitle={t("Filter a period, print a statement or download CSV data.")}
        action={
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={exportCsv}>
              <Download className="h-3.5 w-3.5" /> {t("CSV")}
            </Button>
            <Button size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" /> {t("Print / PDF")}
            </Button>
          </div>
        }
      />

      <Card className="no-print p-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={t("From")} htmlFor="from">
            <Input id="from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field label={t("To")} htmlFor="to">
            <Input id="to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </Field>
          <div className="flex items-end">
            <div className="w-full rounded-xl border border-emerald/20 bg-emerald/6 px-3 py-2.5">
              <p className="text-[9px] uppercase tracking-wider text-white/85">{t("Net movement")}</p>
              <p className="text-sm font-semibold text-white">
                {formatPKR(
                  BigInt(data?.summary.inflowMinor ?? "0") - BigInt(data?.summary.outflowMinor ?? "0")
                )}
              </p>
            </div>
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader
          title={t("Account statement")}
          subtitle={`${profile?.user.fullName ?? t("Customer")} · ${profile?.wallet?.accountNumber ?? "—"} · ${from} ${t("to")} ${to}`}
          action={<span className="text-[10px] text-white/84">{t("Ledger statement")}</span>}
        />
        <div className="mt-3 grid gap-2 px-5 sm:grid-cols-3">
          <div className="rounded-xl border border-white/8 bg-ink/40 px-3 py-2.5">
            <p className="text-[9px] uppercase tracking-wider text-white/85">IBAN</p>
            <p className="truncate font-mono text-xs text-white">{profile?.wallet?.iban ?? "—"}</p>
          </div>
          <div className="rounded-xl border border-white/8 bg-ink/40 px-3 py-2.5">
            <p className="text-[9px] uppercase tracking-wider text-white/85">{t("Money in")}</p>
            <p className="text-xs font-semibold text-mint">{formatPKR(data?.summary.inflowMinor ?? 0)}</p>
          </div>
          <div className="rounded-xl border border-white/8 bg-ink/40 px-3 py-2.5">
            <p className="text-[9px] uppercase tracking-wider text-white/85">{t("Money out")}</p>
            <p className="text-xs font-semibold text-white">{formatPKR(data?.summary.outflowMinor ?? 0)}</p>
          </div>
        </div>

        <div className="mt-4">
          {loading ? (
            <div className="space-y-2 p-5">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-10" />
              ))}
            </div>
          ) : !data?.transactions.length ? (
            <p className="px-5 py-10 text-center text-sm text-white/85">{t("No transactions in this period.")}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead>
                  <tr className="border-y border-white/6 text-[10px] uppercase tracking-wider text-white/85">
                    <th className="px-4 py-2 font-medium">{t("Date")}</th>
                    <th className="px-4 py-2 font-medium">{t("Description")}</th>
                    <th className="px-4 py-2 font-medium">{t("Reference")}</th>
                    <th className="px-4 py-2 font-medium">{t("Status")}</th>
                    <th className="px-4 py-2 text-end font-medium">{t("Debit")}</th>
                    <th className="px-4 py-2 text-end font-medium">{t("Credit")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {data.transactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="whitespace-nowrap px-4 py-2.5 text-white/89">{formatDateTime(tx.createdAt)}</td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <TxIcon direction={tx.direction} type={tx.type} />
                          <span className="text-white/96">{tx.description}</span>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[10px] text-white/86">{tx.reference}</td>
                      <td className="px-4 py-2.5 text-white/89">{t(tx.status)}</td>
                      <td className="px-4 py-2.5 text-end text-white/96">
                        {tx.direction === "DEBIT" ? formatPKR(tx.amountMinor) : "—"}
                      </td>
                      <td className="px-4 py-2.5 text-end text-mint">
                        {tx.direction === "CREDIT" ? formatPKR(tx.amountMinor) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <div className="no-print border-t border-white/6 px-5 py-3 text-[10px] text-white/84">
          {t("Showing up to 50 rows on screen. The CSV export contains every row for the selected period (up to 5,000).")}
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <Card>
          <CardHeader title={t("Indicative exchange rates")} subtitle={t("Reference rates, not tradable quotes")} />
          <div className="mt-3 divide-y divide-white/5">
            {rates?.rates.map((r) => (
              <div key={r.pair} className="flex items-center justify-between px-5 py-2.5 text-xs">
                <span className="text-white/91">{r.pair}</span>
                <span className="font-mono text-white">{r.rate.toFixed(2)}</span>
              </div>
            ))}
            {!rates && <p className="px-5 py-6 text-center text-xs text-white/84">{t("Loading rates…")}</p>}
          </div>
        </Card>
        <div className="space-y-3">
          <Card className="p-4">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-mint" />
              <p className="text-[13px] font-semibold text-white">{t("Multi-currency wallet")}</p>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-white/86">
              {t("The wallet holds PKR. USD, GBP, EUR, AED and SAR rates are shown for reference, and every amount is stored in integer minor units.")}
            </p>
          </Card>
          <Card className="p-4">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-mint" />
              <p className="text-[13px] font-semibold text-white">{t("Reconciliation")}</p>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-white/86">
              {t("Each statement row is backed by a balanced journal entry, so the sum of credits and debits always matches in the ledger.")}
            </p>
          </Card>
          <div className="rounded-xl border border-emerald/20 bg-emerald/6 px-3.5 py-2.5 text-[11px] leading-relaxed text-soft/80">
            {t("Statements are generated from your ledger entries.")}
          </div>
        </div>
      </div>
    </div>
  );
}
