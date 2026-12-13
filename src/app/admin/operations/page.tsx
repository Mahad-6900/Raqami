"use client";

import { useState } from "react";
import {
  Activity,
  BadgeCheck,
  ClipboardList,
  Coins,
  Gauge,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Undo2,
} from "lucide-react";
import { toast } from "sonner";
import { useI18n } from "@/components/i18n/language-provider";
import { PageHeader, StatCard } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { Badge, Card, CardHeader, EmptyState, Skeleton, Tabs, TabsContent, TabsList, TabsTrigger, statusTone } from "@/components/ui/primitives";
import { api, ApiError } from "@/lib/api-client";
import { useApi } from "@/lib/use-api";
import { formatDateTime, formatPKR } from "@/lib/utils";

/* --------------------------- Reconciliation ---------------------------- */
type ReconItem = { check: string; severity: string; ok: boolean; detail: string; reference?: string };
type ReconRun = {
  id: string;
  reference: string;
  status: string;
  checked: number;
  mismatches: number;
  createdBy: string;
  createdAt: string;
};
type ReconResponse = {
  latest: (ReconRun & { report: { items: ReconItem[]; periodStart: string; periodEnd: string } }) | null;
  runs: ReconRun[];
};

function ReconciliationPanel() {
  const { t } = useI18n();
  const { data, loading, reload } = useApi<ReconResponse>("/api/admin/reconciliation");
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    try {
      const result = await api.post<{ status: string; mismatches: number }>("/api/admin/reconciliation");
      toast.success(t("Reconciliation finished: {status} ({count} issue(s)).", { status: result.status, count: result.mismatches }));
      reload(true);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t("Reconciliation failed."));
    } finally {
      setBusy(false);
    }
  }

  const issues = data?.latest?.report.items.filter((i) => !i.ok) ?? [];

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label={t("Last status")}
          value={data?.latest?.status ?? t("Not run")}
          hint={data?.latest ? formatDateTime(data.latest.createdAt) : t("Run the first reconciliation")}
          tone={data?.latest?.status === "MISMATCH" ? "red" : "emerald"}
        />
        <StatCard label={t("Records checked")} value={String(data?.latest?.checked ?? 0)} hint={t("Wallets, journals, payments")} />
        <StatCard
          label={t("Open mismatches")}
          value={String(data?.latest?.mismatches ?? 0)}
          hint={t("Investigate every red item")}
          tone={data?.latest?.mismatches ? "red" : "default"}
        />
      </div>

      <Card>
        <CardHeader
          title={t("Ledger and wallet reconciliation")}
          subtitle={t("Compares wallet balances, journal entries, pending deposits and webhook outcomes.")}
          action={
            <Button size="sm" onClick={run} disabled={busy}>
              <RefreshCw className={busy ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} />
              {busy ? t("Running") : t("Run now")}
            </Button>
          }
        />
        {loading && !data ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-14" />
            ))}
          </div>
        ) : !issues.length ? (
          <EmptyState
            icon={<BadgeCheck className="h-5 w-5" />}
            title={t("No discrepancies")}
            description={t("Every wallet matches its ledger account and all journals balance.")}
          />
        ) : (
          <div className="mt-3 divide-y divide-white/5">
            {issues.map((item, index) => (
              <div key={`${item.check}-${index}`} className="flex items-start gap-3 px-5 py-3">
                <ShieldAlert className={item.severity === "ERROR" ? "mt-0.5 h-4 w-4 text-red-400" : "mt-0.5 h-4 w-4 text-white/96"} />
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] text-white/98">
                    <span className="font-medium text-mint">{item.check}</span>
                    {item.reference ? ` · ${item.reference}` : ""}
                  </p>
                  <p className="text-[11px] text-white/88">{item.detail}</p>
                </div>
                <Badge tone={item.severity === "ERROR" ? "red" : "amber"}>{item.severity}</Badge>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card>
        <CardHeader title={t("Reconciliation history")} subtitle={t("Latest 10 runs")} />
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-xs">
            <thead>
              <tr className="border-y border-white/6 text-[10px] uppercase tracking-wider text-white/85">
                <th className="px-4 py-2 font-medium">{t("Reference")}</th>
                <th className="px-4 py-2 font-medium">{t("Run by")}</th>
                <th className="px-4 py-2 font-medium">{t("Checked")}</th>
                <th className="px-4 py-2 font-medium">{t("Issues")}</th>
                <th className="px-4 py-2 font-medium">{t("Status")}</th>
                <th className="px-4 py-2 font-medium">{t("Date")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {data?.runs.map((run) => (
                <tr key={run.id}>
                  <td className="px-4 py-2 font-mono text-[10px] text-white/89">{run.reference}</td>
                  <td className="px-4 py-2 text-white/91">{run.createdBy}</td>
                  <td className="px-4 py-2 text-white/91">{run.checked}</td>
                  <td className="px-4 py-2 text-white/91">{run.mismatches}</td>
                  <td className="px-4 py-2">
                    <Badge tone={run.status === "MISMATCH" ? "red" : "emerald"}>{run.status}</Badge>
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap text-white/86">{formatDateTime(run.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

/* ------------------------------- Risk ---------------------------------- */
type RiskFlag = {
  id: string;
  reference: string | null;
  rule: string;
  ruleLabel: string;
  severity: string;
  score: number;
  status: string;
  note: string | null;
  customer: string;
  customerEmail: string;
  createdAt: string;
};
type RiskResponse = {
  flags: RiskFlag[];
  pagination: { page: number; total: number; pages: number };
};

function MonitoringPanel() {
  const { t } = useI18n();
  const [status, setStatus] = useState("OPEN");
  const [page, setPage] = useState(1);
  const { data, loading, reload } = useApi<RiskResponse>(
    `/api/admin/risk?status=${status}&page=${page}`
  );
  const [busy, setBusy] = useState<string | null>(null);

  async function review(id: string, next: string) {
    setBusy(id);
    try {
      await api.patch("/api/admin/risk", { id, status: next });
      toast.success(t("Flag marked {status}.", { status: t(next) }));
      reload(true);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t("Could not update the flag."));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label={t("Open flags")} value={String(data?.pagination.total ?? 0)} hint={t("Awaiting review")} tone="amber" />
        <StatCard label={t("Rules")} value="4" hint={t("Amount, velocity, failures, new account")} />
        <StatCard label={t("Action")} value={t("Review")} hint={t("Flags never block payments automatically")} />
      </div>

      <Card>
        <CardHeader
          title={t("Suspicious activity")}
          subtitle={t("Rule-based flags raised on transfers, bills and top-ups.")}
          action={
            <Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="w-36" aria-label={t("Flag status")}>
              {["OPEN", "REVIEWED", "CLEARED", "CONFIRMED", "ALL"].map((s) => (
                <option key={s} value={s}>{s === "ALL" ? t("All flags") : t(s)}</option>
              ))}
            </Select>
          }
        />
        {loading && !data ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-16" />
            ))}
          </div>
        ) : !data?.flags.length ? (
          <EmptyState icon={<ShieldAlert className="h-5 w-5" />} title={t("No flags")} description={t("No transactions matched a monitoring rule.")} />
        ) : (
          <div className="mt-3 divide-y divide-white/5">
            {data.flags.map((flag) => (
              <div key={flag.id} className="flex flex-wrap items-start gap-3 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] text-white">
                    <span className="font-medium text-mint">{flag.ruleLabel}</span>
                    <span className="text-white/85"> · {flag.customer}</span>
                  </p>
                  <p className="text-[11px] text-white/88">{flag.note}</p>
                  <p className="text-[10px] text-white/84">
                    {flag.reference ?? t("No reference")} · {t("score")} {flag.score} · {formatDateTime(flag.createdAt)}
                  </p>
                </div>
                <Badge tone={flag.severity === "HIGH" ? "red" : flag.severity === "MEDIUM" ? "amber" : "slate"}>
                  {flag.severity}
                </Badge>
                <Badge tone={statusTone(flag.status)}>{flag.status}</Badge>
                {flag.status === "OPEN" && (
                  <div className="flex gap-1.5">
                    <Button size="sm" variant="secondary" disabled={busy === flag.id} onClick={() => review(flag.id, "CLEARED")}>
                      {t("Clear")}
                    </Button>
                    <Button size="sm" variant="secondary" disabled={busy === flag.id} onClick={() => review(flag.id, "CONFIRMED")}>
                      {t("Confirm")}
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        {data && data.pagination.pages > 1 && (
          <div className="flex items-center justify-between border-t border-white/6 px-4 py-3 text-[11px] text-white/86">
            <span>{t("Page")} {data.pagination.page} {t("of")} {data.pagination.pages}</span>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>{t("Previous")}</Button>
              <Button size="sm" variant="secondary" disabled={page >= data.pagination.pages} onClick={() => setPage((p) => p + 1)}>{t("Next")}</Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

/* ------------------------------ Refunds -------------------------------- */
type Refund = {
  id: string;
  reference: string;
  transactionReference: string;
  amountMinor: string;
  kind: string;
  reason: string;
  status: string;
  createdBy: string | null;
  createdAt: string;
};

function RefundPanel() {
  const { t } = useI18n();
  const { data, loading, reload } = useApi<{ refunds: Refund[] }>("/api/admin/refunds");
  const [reference, setReference] = useState("");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    try {
      const result = await api.post<{ reference: string; amountMinor: string }>("/api/admin/refunds", {
        transactionReference: reference,
        amount: amount.trim() || undefined,
        reason,
        idempotencyKey: `refund-${reference}-${amount}-${Date.now()}`,
      });
      toast.success(t("Refund {reference} completed for {amount}.", { reference: result.reference, amount: formatPKR(result.amountMinor) }));
      setReference("");
      setAmount("");
      setReason("");
      reload(true);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t("Refund failed."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          title={t("Issue a refund")}
          subtitle={t("Credits the customer wallet and posts a balanced journal. Full and partial refunds are supported.")}
        />
        <div className="grid gap-3 p-5 sm:grid-cols-2">
          <label className="space-y-1.5">
            <span className="text-[11px] font-medium uppercase tracking-wider text-white/86">{t("Transaction reference")}</span>
            <Input value={reference} onChange={(e) => setReference(e.target.value.toUpperCase())} placeholder="RQ-XXXXXX" />
          </label>
          <label className="space-y-1.5">
            <span className="text-[11px] font-medium uppercase tracking-wider text-white/86">{t("Amount (leave empty for full)")}</span>
            <Input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="500.00" inputMode="decimal" />
          </label>
          <label className="space-y-1.5 sm:col-span-2">
            <span className="text-[11px] font-medium uppercase tracking-wider text-white/86">{t("Reason")}</span>
            <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("Duplicate payment, service not delivered...")} />
          </label>
          <div className="sm:col-span-2">
            <Button onClick={submit} disabled={busy || !reference || reason.trim().length < 5}>
              <Undo2 className="h-3.5 w-3.5" />
              {busy ? t("Processing") : t("Refund to wallet")}
            </Button>
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader title={t("Refund history")} subtitle={t("Latest 25 refunds")} />
        {loading && !data ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : !data?.refunds.length ? (
          <EmptyState icon={<RotateCcw className="h-5 w-5" />} title={t("No refunds yet")} description={t("Refunds appear here with their ledger reference.")} />
        ) : (
          <div className="mt-3 divide-y divide-white/5">
            {data.refunds.map((refund) => (
              <div key={refund.id} className="flex flex-wrap items-center gap-3 px-5 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] text-white">
                    {refund.reference} <span className="text-white/85">{t("for")} {refund.transactionReference}</span>
                  </p>
                  <p className="truncate text-[10px] text-white/85">
                    {refund.reason} · {refund.createdBy ?? "system"} · {formatDateTime(refund.createdAt)}
                  </p>
                </div>
                <Badge tone="slate">{refund.kind}</Badge>
                <Badge tone={statusTone(refund.status)}>{refund.status}</Badge>
                <span className="text-[12px] font-medium text-white/98">{formatPKR(refund.amountMinor)}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

/* ------------------------------- Limits -------------------------------- */
type LimitChannel = {
  channel: string;
  label: string;
  dailyMinor: string;
  weeklyMinor: string;
  monthlyMinor: string;
  custom: boolean;
};
type LimitsResponse = {
  channels: Array<{ value: string; label: string }>;
  customers: Array<{ userId: string; fullName: string; email: string; channels: LimitChannel[] }>;
};

function LimitsPanel() {
  const { t } = useI18n();
  const { data, loading, reload } = useApi<LimitsResponse>("/api/admin/limits");
  const [userId, setUserId] = useState("");
  const [channel, setChannel] = useState("WALLET");
  const [daily, setDaily] = useState("");
  const [weekly, setWeekly] = useState("");
  const [monthly, setMonthly] = useState("");
  const [busy, setBusy] = useState(false);

  const selected = data?.customers.find((c) => c.userId === userId);
  const activeChannel = selected?.channels.find((c) => c.channel === channel);

  function pickChannel(next: string) {
    setChannel(next);
    const found = selected?.channels.find((c) => c.channel === next);
    if (found) {
      setDaily((Number(found.dailyMinor) / 100).toString());
      setWeekly((Number(found.weeklyMinor) / 100).toString());
      setMonthly((Number(found.monthlyMinor) / 100).toString());
    }
  }

  function pickCustomer(next: string) {
    setUserId(next);
    const customer = data?.customers.find((c) => c.userId === next);
    const found = customer?.channels.find((c) => c.channel === channel);
    if (found) {
      setDaily((Number(found.dailyMinor) / 100).toString());
      setWeekly((Number(found.weeklyMinor) / 100).toString());
      setMonthly((Number(found.monthlyMinor) / 100).toString());
    }
  }

  async function save() {
    setBusy(true);
    try {
      await api.patch("/api/admin/limits", { userId, channel, daily, weekly, monthly });
      toast.success(t("Transaction limits updated."));
      reload(true);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t("Could not update limits."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title={t("Customer limits")} subtitle={t("Daily, weekly and monthly caps per channel. The API enforces them on every payment.")} />
        {loading && !data ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : (
          <div className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-4">
            <label className="space-y-1.5 sm:col-span-2">
              <span className="text-[11px] font-medium uppercase tracking-wider text-white/86">{t("Customer")}</span>
              <Select value={userId} onChange={(e) => pickCustomer(e.target.value)}>
                <option value="">{t("Choose a customer")}</option>
                {data?.customers.map((customer) => (
                  <option key={customer.userId} value={customer.userId}>
                    {customer.fullName} · {customer.email}
                  </option>
                ))}
              </Select>
            </label>
            <label className="space-y-1.5">
              <span className="text-[11px] font-medium uppercase tracking-wider text-white/86">{t("Channel")}</span>
              <Select value={channel} onChange={(e) => pickChannel(e.target.value)}>
                {data?.channels.map((c) => (
                  <option key={c.value} value={c.value}>{t(c.label)}</option>
                ))}
              </Select>
            </label>
            <div className="flex items-end">
              <Badge tone={activeChannel?.custom ? "emerald" : "slate"}>
                {activeChannel?.custom ? t("Custom limits") : t("Default limits")}
              </Badge>
            </div>
            <label className="space-y-1.5">
              <span className="text-[11px] font-medium uppercase tracking-wider text-white/86">{t("Daily (PKR)")}</span>
              <Input value={daily} onChange={(e) => setDaily(e.target.value)} inputMode="decimal" />
            </label>
            <label className="space-y-1.5">
              <span className="text-[11px] font-medium uppercase tracking-wider text-white/86">{t("Weekly (PKR)")}</span>
              <Input value={weekly} onChange={(e) => setWeekly(e.target.value)} inputMode="decimal" />
            </label>
            <label className="space-y-1.5">
              <span className="text-[11px] font-medium uppercase tracking-wider text-white/86">{t("Monthly (PKR)")}</span>
              <Input value={monthly} onChange={(e) => setMonthly(e.target.value)} inputMode="decimal" />
            </label>
            <div className="flex items-end">
              <Button onClick={save} disabled={busy || !userId || !daily || !weekly || !monthly}>
                <Gauge className="h-3.5 w-3.5" />
                {busy ? t("Saving") : t("Save limits")}
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

/* -------------------------------- Jobs --------------------------------- */
type Job = {
  id: string;
  type: string;
  label: string;
  status: string;
  attempts: number;
  maxAttempts: number;
  lastError: string | null;
  result: string | null;
  runAt: string;
  createdAt: string;
};

function JobsPanel() {
  const { t } = useI18n();
  const { data, loading, reload } = useApi<{ jobs: Job[] }>("/api/admin/jobs");
  const [busy, setBusy] = useState(false);

  async function post(action: "run-due" | "enqueue-daily") {
    setBusy(true);
    try {
      const result = await api.post<{ queued?: number; results?: unknown[] }>("/api/admin/jobs", { action });
      toast.success(
        action === "run-due"
          ? t("Ran {count} due job(s).", { count: result.results?.length ?? 0 })
          : t("Queued {count} job(s).", { count: result.queued ?? 0 })
      );
      reload(true);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t("Could not run jobs."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          title={t("Background jobs")}
          subtitle={t("Reconciliation, webhook retry, deposit expiry and session cleanup run from this queue.")}
          action={
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" disabled={busy} onClick={() => post("enqueue-daily")}>
                {t("Queue daily")}
              </Button>
              <Button size="sm" disabled={busy} onClick={() => post("run-due")}>
                <Play className="h-3.5 w-3.5" /> {t("Run due")}
              </Button>
            </div>
          }
        />
        {loading && !data ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : !data?.jobs.length ? (
          <EmptyState icon={<Activity className="h-5 w-5" />} title={t("No jobs queued")} description={t("Queue the daily jobs or wait for the cron endpoint.")} />
        ) : (
          <div className="mt-3 divide-y divide-white/5">
            {data.jobs.map((job) => (
              <div key={job.id} className="flex flex-wrap items-center gap-3 px-5 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] text-white">{job.label}</p>
                  <p className="truncate text-[10px] text-white/85">
                    {job.attempts}/{job.maxAttempts} {t("attempts")} · {t("run")} {formatDateTime(job.runAt)}
                    {job.lastError ? ` · ${job.lastError}` : ""}
                  </p>
                </div>
                <Badge tone={statusTone(job.status)}>{job.status}</Badge>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

/* -------------------------------- Audit -------------------------------- */
type AuditLog = {
  id: string;
  actorEmail: string;
  action: string;
  entity: string;
  entityId: string | null;
  ip: string | null;
  metadata: string | null;
  createdAt: string;
};

function AuditPanel() {
  const { t } = useI18n();
  const [q, setQ] = useState("");
  const [action, setAction] = useState("");
  const [page, setPage] = useState(1);
  const { data, loading } = useApi<{
    logs: AuditLog[];
    actions: string[];
    pagination: { page: number; pages: number; total: number };
  }>(`/api/admin/audit?q=${encodeURIComponent(q)}&action=${encodeURIComponent(action)}&page=${page}`);

  return (
    <Card>
      <CardHeader title={t("Audit trail")} subtitle={t("Immutable record of customer and administrator actions.")} />
      <div className="flex flex-col gap-2 p-4 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/84" />
          <Input
            value={q}
            onChange={(e) => { setQ(e.target.value); setPage(1); }}
            placeholder={t("Search actor, action, entity or IP")}
            className="pl-9"
            aria-label={t("Search audit log")}
          />
        </div>
        <Select
          value={action}
          onChange={(e) => { setAction(e.target.value); setPage(1); }}
          className="sm:w-52"
          aria-label={t("Filter by action")}
        >
          <option value="">{t("All actions")}</option>
          {data?.actions.map((a) => (
            <option key={a} value={a}>{a}</option>
          ))}
        </Select>
      </div>

      {loading && !data ? (
        <div className="space-y-2 p-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-12" />
          ))}
        </div>
      ) : !data?.logs.length ? (
        <EmptyState icon={<ClipboardList className="h-5 w-5" />} title={t("No audit records")} description={t("Change the filters.")} />
      ) : (
        <>
          <div className="divide-y divide-white/5">
            {data.logs.map((log) => (
              <div key={log.id} className="px-5 py-2.5">
                <p className="text-[12px] text-white/96">
                  <span className="font-medium text-mint">{log.action}</span> · {log.entity}
                  {log.entityId ? ` #${log.entityId.slice(-6)}` : ""}
                </p>
                <p className="text-[10px] text-white/85">
                  {log.actorEmail} · {log.ip ?? t("no IP")} · {formatDateTime(log.createdAt)}
                </p>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between border-t border-white/6 px-4 py-3 text-[11px] text-white/86">
            <span>{data.pagination.total} {t("records")} · {t("page")} {data.pagination.page} {t("of")} {data.pagination.pages}</span>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>{t("Previous")}</Button>
              <Button size="sm" variant="secondary" disabled={page >= data.pagination.pages} onClick={() => setPage((p) => p + 1)}>{t("Next")}</Button>
            </div>
          </div>
        </>
      )}
    </Card>
  );
}

/* -------------------------------- Page --------------------------------- */
export default function AdminOperationsPage() {
  const { t } = useI18n();
  return (
    <div className="space-y-4">
      <PageHeader
        title={t("Operations")}
        subtitle={t("Reconciliation, risk review, refunds, limits, jobs and the audit trail.")}
        action={
          <Badge tone="emerald">
            <Coins className="h-3 w-3" /> {t("Ledger-first controls")}
          </Badge>
        }
      />

      <Tabs defaultValue="reconciliation">
        <TabsList>
          <TabsTrigger value="reconciliation">{t("Reconciliation")}</TabsTrigger>
          <TabsTrigger value="monitoring">{t("Monitoring")}</TabsTrigger>
          <TabsTrigger value="refunds">{t("Refunds")}</TabsTrigger>
          <TabsTrigger value="limits">{t("Limits")}</TabsTrigger>
          <TabsTrigger value="jobs">{t("Jobs")}</TabsTrigger>
          <TabsTrigger value="audit">{t("Audit")}</TabsTrigger>
        </TabsList>

        <TabsContent value="reconciliation" className="mt-4">
          <ReconciliationPanel />
        </TabsContent>
        <TabsContent value="monitoring" className="mt-4">
          <MonitoringPanel />
        </TabsContent>
        <TabsContent value="refunds" className="mt-4">
          <RefundPanel />
        </TabsContent>
        <TabsContent value="limits" className="mt-4">
          <LimitsPanel />
        </TabsContent>
        <TabsContent value="jobs" className="mt-4">
          <JobsPanel />
        </TabsContent>
        <TabsContent value="audit" className="mt-4">
          <AuditPanel />
        </TabsContent>
      </Tabs>
    </div>
  );
}
