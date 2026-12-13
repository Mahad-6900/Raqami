"use client";

import { useState } from "react";
import { ArrowDownToLine, ArrowUpFromLine, HandCoins, Loader2, MapPin } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, StatCard } from "@/components/dashboard/widgets";
import { Badge, Card, CardHeader, EmptyState, statusTone } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { useApi } from "@/lib/use-api";
import { api, ApiError } from "@/lib/api-client";
import { useI18n } from "@/components/i18n/language-provider";
import { formatDateTime, formatPKR } from "@/lib/utils";

type AgentData = {
  agent: {
    id: string;
    agentCode: string;
    businessName: string;
    city: string;
    area: string | null;
    status: string;
    cashBalanceMinor: string;
    dailyLimitMinor: string;
    commissionBps: number;
  };
  stats: { pendingCount: number; confirmedCount: number; volumeMinor: string; commissionMinor: string };
  pending: Array<{
    id: string;
    reference: string;
    code: string;
    type: string;
    amountMinor: string;
    customer: string;
    email: string;
    expiresAt: string;
    createdAt: string;
  }>;
  recent: Array<{ id: string; reference: string; type: string; amountMinor: string; status: string; customer: string; createdAt: string }>;
};

export default function AgentPage() {
  const { t } = useI18n();
  const { data, loading, error, reload } = useApi<AgentData>("/api/agent");
  const [busy, setBusy] = useState<string | null>(null);

  async function act(id: string, action: "CONFIRM" | "REJECT") {
    setBusy(id + action);
    try {
      await api.patch("/api/agent", { id, action });
      toast.success(action === "CONFIRM" ? t("Cash request confirmed") : t("Cash request rejected"));
      reload(true);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Could not update the request."));
    } finally {
      setBusy(null);
    }
  }

  if (error) {
    return (
      <Card>
        <EmptyState icon={<HandCoins className="h-5 w-5" />} title={t("Agent profile not available")} description={error ?? undefined} />
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={data?.agent.businessName ?? t("agent.title")}
        subtitle={data ? `${data.agent.agentCode} · ${data.agent.area ? `${data.agent.area}, ` : ""}${data.agent.city} · ${data.agent.status}` : t("agent.subtitle")}
        action={<Badge tone={statusTone(data?.agent.status ?? "PENDING")}>{data?.agent.status ? t(data.agent.status) : t("Loading")}</Badge>}
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label={t("Cash balance")} value={formatPKR(data?.agent.cashBalanceMinor ?? "0")} hint={t("Simulated agent cash")} tone="emerald" />
        <StatCard label={t("Pending")} value={String(data?.stats.pendingCount ?? 0)} hint={t("Customer requests")} tone={data?.stats.pendingCount ? "amber" : "default"} />
        <StatCard label={t("Volume")} value={formatPKR(data?.stats.volumeMinor ?? "0")} hint={t("Confirmed requests")} />
        <StatCard label={t("Commission")} value={formatPKR(data?.stats.commissionMinor ?? "0")} hint={t("{rate}% rate", { rate: (data?.agent.commissionBps ?? 0) / 100 })} />
      </div>

      <div className="rounded-2xl border border-emerald/35 bg-emerald/15 px-4 py-3 text-[11px] text-white">
        {t("Simulated")}: {t("confirm only after you have handled the cash with the customer. This demo does not move real cash.")}
      </div>

      <Card>
        <CardHeader title={t("Pending cash requests")} subtitle={t("Verify the customer and the 6 digit code before you confirm.")} />
        {loading && !data ? (
          <div className="space-y-2 p-4">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton h-20 rounded-xl" />)}</div>
        ) : !data?.pending.length ? (
          <EmptyState icon={<HandCoins className="h-5 w-5" />} title={t("No pending requests")} description={t("New customer requests will appear here.")} />
        ) : (
          <ul className="mt-3 divide-y divide-white/5">
            {data.pending.map((request) => (
              <li key={request.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald/20 bg-emerald/10 text-mint">
                  {request.type === "DEPOSIT" ? <ArrowDownToLine className="h-4 w-4" /> : <ArrowUpFromLine className="h-4 w-4" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium text-white">{request.customer} · {request.type === "DEPOSIT" ? t("Cash in") : t("Cash out")}</p>
                  <p className="text-[11px] text-white/86">{request.reference} · {formatDateTime(request.createdAt)}</p>
                  <p className="text-[10px] text-white/84">{t("Expires")} {formatDateTime(request.expiresAt)}</p>
                </div>
                <div className="rounded-lg border border-emerald/25 bg-emerald/10 px-3 py-1.5 text-center">
                  <p className="text-[9px] uppercase tracking-wider text-white/86">{t("Code")}</p>
                  <p className="font-mono text-sm font-bold tracking-[0.2em] text-mint">{request.code}</p>
                </div>
                <p className="whitespace-nowrap text-sm font-semibold text-white">{formatPKR(request.amountMinor)}</p>
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => act(request.id, "CONFIRM")} disabled={busy !== null}>
                    {busy === request.id + "CONFIRM" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} {t("Confirm")}
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => act(request.id, "REJECT")} disabled={busy !== null}>
                    {busy === request.id + "REJECT" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} {t("Reject")}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <CardHeader title={t("Recent requests")} subtitle={t("Confirmed and rejected requests")} />
        {!data?.recent.length ? (
          <EmptyState icon={<MapPin className="h-5 w-5" />} title={t("No history yet")} description={t("Confirmed requests will appear here.")} />
        ) : (
          <ul className="mt-3 divide-y divide-white/5">
            {data.recent.map((request) => (
              <li key={request.id} className="flex items-center justify-between gap-3 px-5 py-3 text-xs">
                <div>
                  <p className="text-white/96">{request.customer} · {request.type === "DEPOSIT" ? t("Cash in") : t("Cash out")}</p>
                  <p className="text-[10px] text-white/84">{request.reference} · {formatDateTime(request.createdAt)}</p>
                </div>
                <div className="text-end">
                  <p className="font-semibold text-white">{formatPKR(request.amountMinor)}</p>
                  <Badge tone={statusTone(request.status)}>{t(request.status)}</Badge>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
