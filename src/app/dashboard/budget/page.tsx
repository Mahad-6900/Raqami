"use client";

import { useState } from "react";
import { Loader2, PieChart, Save, Wallet } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, StatCard } from "@/components/dashboard/widgets";
import { Card, CardHeader, EmptyState } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { useApi } from "@/lib/use-api";
import { api, ApiError } from "@/lib/api-client";
import { useI18n } from "@/components/i18n/language-provider";
import { formatPKR } from "@/lib/utils";

type BudgetData = {
  month: string;
  budget: { totalMinor: string; categories: Array<{ category: string; limitMinor: string }> } | null;
  spentMinor: string;
  remainingMinor: string | null;
  categories: Array<{ name: string; valueMinor: string }>;
};

const COLORS = ["#16865D", "#A5D9BE", "#2F7E67", "#7FC6A4", "#4E9C7F", "#C8E4D5"];

export default function BudgetPage() {
  const { t } = useI18n();
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const { data, loading, reload } = useApi<BudgetData>(`/api/budget?month=${month}`);
  const [total, setTotal] = useState("");
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!total) return toast.error(t("Enter a monthly budget."));
    setBusy(true);
    try {
      await api.post("/api/budget", { month, total });
      toast.success(t("Budget saved"));
      reload(true);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t("Could not save the budget."));
    } finally {
      setBusy(false);
    }
  }

  const spent = Number(data?.spentMinor ?? 0);
  const budget = Number(data?.budget?.totalMinor ?? 0);
  const progress = budget > 0 ? Math.min(100, (spent / budget) * 100) : 0;
  const maxCategory = Math.max(1, ...(data?.categories ?? []).map((c) => Number(c.valueMinor)));

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("budget.title")}
        subtitle={t("budget.subtitle")}
        action={
          <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="h-9 w-40 text-xs" />
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label={t("budget.monthly")} value={data?.budget ? formatPKR(data.budget.totalMinor) : t("Not set")} hint={data?.month ?? month} tone={data?.budget ? "emerald" : "default"} icon={<Wallet className="h-4 w-4" />} />
        <StatCard label={t("budget.spent")} value={formatPKR(data?.spentMinor ?? "0")} hint={t("Completed debits")} />
        <StatCard label={t("budget.remaining")} value={data?.remainingMinor ? formatPKR(data.remainingMinor) : "—"} hint={t("Budget minus spending")} tone={data?.remainingMinor && Number(data.remainingMinor) < 0 ? "red" : "default"} />
      </div>

      <Card className="p-5">
        <CardHeader title={t("Set a monthly budget")} subtitle={t("This is a planning limit. It does not block payments.")} />
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <Field label={t("Total budget (PKR)")} className="min-w-[220px] flex-1">
            <Input value={total} onChange={(e) => setTotal(e.target.value)} inputMode="decimal" placeholder={data?.budget ? String(Number(data.budget.totalMinor) / 100) : "50,000.00"} />
          </Field>
          <Button onClick={save} disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {t("common.save")}</Button>
        </div>
        {data?.budget && (
          <div className="mt-5">
            <div className="flex items-center justify-between text-[11px] text-white/88">
              <span>{formatPKR(data.spentMinor)} {t("spent")}</span>
              <span>{progress.toFixed(0)}% {t("used")}</span>
            </div>
            <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-white/8">
              <div className={`h-full rounded-full transition-all ${progress > 90 ? "bg-red-400" : "bg-gradient-to-r from-emerald to-mint"}`} style={{ width: `${Math.max(1, progress)}%` }} />
            </div>
            {progress > 80 && <p className="mt-2 text-[11px] text-white">{t("You have used more than 80% of this month's budget.")}</p>}
          </div>
        )}
      </Card>

      <Card>
        <CardHeader title={t("budget.categories")} subtitle={t("Where your money went this month")} />
        {loading && !data ? (
          <div className="space-y-2 p-4">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton h-10 rounded-lg" />)}</div>
        ) : !data?.categories.length ? (
          <EmptyState icon={<PieChart className="h-5 w-5" />} title={t("No spending yet")} description={t("Completed payments will appear here.")} />
        ) : (
          <div className="mt-4 space-y-3 p-5 pt-0">
            {data.categories.map((category, index) => (
              <div key={category.name}>
                <div className="flex items-center justify-between text-[12px]">
                  <span className="flex items-center gap-2 text-white/94">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: COLORS[index % COLORS.length] }} />
                    {t(category.name)}
                  </span>
                  <span className="font-semibold text-white">{formatPKR(category.valueMinor)}</span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/6">
                  <div className="h-full rounded-full" style={{ width: `${(Number(category.valueMinor) / maxCategory) * 100}%`, background: COLORS[index % COLORS.length] }} />
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <div className="rounded-2xl border border-white/8 bg-ink-2/50 p-4 text-[11px] leading-relaxed text-white/86">
        {t("Categories include transfers, bills, mobile top-ups, card spending, QR payments, cash and savings. Savings contributions lower your wallet but increase a goal balance, so they are shown as an outflow here.")}
      </div>
    </div>
  );
}
