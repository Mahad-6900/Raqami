"use client";

import { useState } from "react";
import { CalendarClock, Loader2, Pause, Play, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, StatCard } from "@/components/dashboard/widgets";
import { Badge, Card, CardHeader, EmptyState, statusTone } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { useApi } from "@/lib/use-api";
import { api, ApiError } from "@/lib/api-client";
import { BANKS, BILLERS } from "@/lib/banks";
import { useI18n } from "@/components/i18n/language-provider";
import { formatDateTime, formatPKR } from "@/lib/utils";

type Schedule = {
  id: string;
  type: string;
  frequency: string;
  bankCode: string | null;
  accountNumber: string | null;
  accountTitle: string | null;
  providerCode: string | null;
  consumerNumber: string | null;
  amountMinor: string;
  purpose: string | null;
  startAt: string;
  endAt: string | null;
  nextRunAt: string;
  lastRunAt: string | null;
  status: string;
  failureReason: string | null;
};

const FREQUENCIES = [
  ["ONCE", "One time"],
  ["DAILY", "Every day"],
  ["WEEKLY", "Every week"],
  ["MONTHLY", "Every month"],
] as const;

const frequencyLabel: Record<string, string> = {
  ONCE: "One time",
  DAILY: "Every day",
  WEEKLY: "Every week",
  MONTHLY: "Every month",
};

function defaultStart() {
  const date = new Date(Date.now() + 60 * 60 * 1000);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

export default function ScheduledPage() {
  const { t } = useI18n();
  const { data, loading, reload } = useApi<{ schedules: Schedule[] }>("/api/scheduled");
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    type: "TRANSFER",
    frequency: "ONCE",
    bankCode: "HBL",
    accountNumber: "",
    accountTitle: "",
    providerCode: "IESCO",
    consumerNumber: "",
    amount: "",
    purpose: "",
    startAt: defaultStart(),
    endAt: "",
    pin: "",
  });

  async function create() {
    if (!form.amount || form.pin.length !== 4) return toast.error(t("Enter an amount and your 4 digit PIN."));
    setBusy(true);
    try {
      await api.post("/api/scheduled", {
        ...form,
        startAt: new Date(form.startAt).toISOString(),
        endAt: form.endAt ? new Date(form.endAt).toISOString() : undefined,
      });
      toast.success(t("Payment scheduled"));
      setShowForm(false);
      setForm({ ...form, amount: "", pin: "", accountNumber: "", accountTitle: "", consumerNumber: "", purpose: "" });
      reload(true);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t("Could not schedule the payment."));
    } finally {
      setBusy(false);
    }
  }

  async function update(id: string, action: "PAUSE" | "RESUME" | "CANCEL") {
    try {
      await api.patch(`/api/scheduled/${id}`, { action });
      toast.success(t("Schedule updated"));
      reload(true);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t("Could not update the schedule."));
    }
  }

  const active = data?.schedules.filter((s) => s.status === "ACTIVE").length ?? 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("scheduled.title")}
        subtitle={t("scheduled.subtitle")}
        action={<Button size="sm" onClick={() => setShowForm((v) => !v)}><Plus className="h-3.5 w-3.5" /> {t("scheduled.create")}</Button>}
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label={t("Active")} value={String(active)} hint={t("Future and recurring")} tone="emerald" />
        <StatCard label={t("Total")} value={String(data?.schedules.length ?? 0)} hint={t("All schedules")} />
        <StatCard label={t("Execution")} value="Cron" hint={t("Runs through the background job endpoint")} />
      </div>

      {showForm && (
        <Card className="p-5">
          <CardHeader title={t("scheduled.create")} subtitle={t("The PIN authorises this schedule. Each run is ledger-backed.")} />
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Field label={t("Payment type")}>
              <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className="h-11 w-full rounded-xl border border-white/10 bg-ink-2 px-3 text-sm text-white">
                <option value="TRANSFER">{t("Bank transfer")}</option>
                <option value="BILL">{t("Bill payment")}</option>
              </select>
            </Field>
            <Field label={t("Frequency")}>
              <select value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value })} className="h-11 w-full rounded-xl border border-white/10 bg-ink-2 px-3 text-sm text-white">
                {FREQUENCIES.map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
              </select>
            </Field>

            {form.type === "TRANSFER" ? (
              <>
                <Field label={t("Bank")}>
                  <select value={form.bankCode} onChange={(e) => setForm({ ...form, bankCode: e.target.value })} className="h-11 w-full rounded-xl border border-white/10 bg-ink-2 px-3 text-sm text-white">
                    {BANKS.filter((b) => b.code !== "RAQAMI").map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
                  </select>
                </Field>
                <Field label={t("Account number")}><Input value={form.accountNumber} onChange={(e) => setForm({ ...form, accountNumber: e.target.value })} placeholder="0123456789012" /></Field>
                <Field label={t("Account title")} className="sm:col-span-2"><Input value={form.accountTitle} onChange={(e) => setForm({ ...form, accountTitle: e.target.value })} placeholder={t("Imran Properties")} /></Field>
              </>
            ) : (
              <>
                <Field label={t("Biller")}>
                  <select value={form.providerCode} onChange={(e) => setForm({ ...form, providerCode: e.target.value })} className="h-11 w-full rounded-xl border border-white/10 bg-ink-2 px-3 text-sm text-white">
                    {BILLERS.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
                  </select>
                </Field>
                <Field label={t("Consumer number")}><Input value={form.consumerNumber} onChange={(e) => setForm({ ...form, consumerNumber: e.target.value })} placeholder="1029384756" /></Field>
              </>
            )}

            <Field label={t("Amount (PKR)")}><Input value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} inputMode="decimal" placeholder="5,000.00" /></Field>
            <Field label={t("Purpose (optional)")}><Input value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })} placeholder={t("Rent")} /></Field>
            <Field label={t("Start date and time")}><Input type="datetime-local" value={form.startAt} onChange={(e) => setForm({ ...form, startAt: e.target.value })} /></Field>
            <Field label={t("End date (optional)")}><Input type="datetime-local" value={form.endAt} onChange={(e) => setForm({ ...form, endAt: e.target.value })} /></Field>
            <Field label={t("common.pin")}><Input value={form.pin} onChange={(e) => setForm({ ...form, pin: e.target.value.replace(/\D/g, "").slice(0, 4) })} type="password" inputMode="numeric" maxLength={4} placeholder="••••" /></Field>
          </div>
          <div className="mt-4 flex gap-2">
            <Button onClick={create} disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CalendarClock className="h-4 w-4" />} {t("Schedule")}</Button>
            <Button variant="ghost" onClick={() => setShowForm(false)}>{t("common.cancel")}</Button>
          </div>
        </Card>
      )}

      <Card>
        <CardHeader title={t("scheduled.upcoming")} subtitle={t("Paused and cancelled schedules stay in the list.")} />
        {loading && !data ? (
          <div className="space-y-2 p-4">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton h-16 rounded-xl" />)}</div>
        ) : !data?.schedules.length ? (
          <EmptyState icon={<CalendarClock className="h-5 w-5" />} title={t("No scheduled payments")} description={t("Plan a rent, bill or savings transfer.")} action={<Button size="sm" onClick={() => setShowForm(true)}>{t("Schedule a payment")}</Button>} />
        ) : (
          <ul className="mt-3 divide-y divide-white/5">
            {data.schedules.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald/20 bg-emerald/10 text-mint"><CalendarClock className="h-4 w-4" /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium text-white">
                    {s.type === "BILL" ? `${s.providerCode} ${t("bill")}` : `${s.bankCode} ${t("transfer")}`} · {formatPKR(s.amountMinor)}
                  </p>
                  <p className="text-[11px] text-white/86">
                    {s.type === "BILL" ? `${t("Consumer")} ${s.consumerNumber}` : `${s.accountTitle} · ${s.accountNumber}`}
                  </p>
                  <p className="text-[10px] text-white/84">
                    {t(frequencyLabel[s.frequency] ?? s.frequency)} · {t("next")} {formatDateTime(s.nextRunAt)} · {t(s.status)}
                  </p>
                  {s.failureReason && <p className="text-[10px] text-white">{s.failureReason}</p>}
                </div>
                <Badge tone={statusTone(s.status)}>{t(s.status)}</Badge>
                <div className="flex gap-1">
                  {s.status === "ACTIVE" && <Button size="sm" variant="ghost" onClick={() => update(s.id, "PAUSE")} aria-label={t("Pause")}><Pause className="h-3.5 w-3.5" /></Button>}
                  {s.status === "PAUSED" && <Button size="sm" variant="ghost" onClick={() => update(s.id, "RESUME")} aria-label={t("Resume")}><Play className="h-3.5 w-3.5" /></Button>}
                  {!["CANCELLED", "COMPLETED"].includes(s.status) && <Button size="sm" variant="ghost" onClick={() => update(s.id, "CANCEL")} aria-label={t("Cancel")}><X className="h-3.5 w-3.5" /></Button>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
