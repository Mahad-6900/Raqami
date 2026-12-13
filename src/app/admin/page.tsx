"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { AlertTriangle, ArrowRight, CheckCircle2, Landmark, Users, Wallet } from "lucide-react";
import { useI18n } from "@/components/i18n/language-provider";
import { PageHeader, StatCard } from "@/components/dashboard/widgets";
import { Badge, Card, CardHeader, Skeleton, statusTone } from "@/components/ui/primitives";
import { useApi } from "@/lib/use-api";
import { formatDateTime, formatPKR } from "@/lib/utils";

type Overview = {
  stats: {
    customers: number;
    activeAccounts: number;
    totalDepositsMinor: string;
    totalWithdrawalsMinor: string;
    custodiedMinor: string;
    transactionCount: number;
    kycPending: number;
    cardApplicationsPending: number;
    failedCount: number;
    ledgerBalanced: boolean;
    ledgerLines: number;
  };
  volumeSeries: Array<{ month: string; label: string; volume: number; count: number }>;
  typeSplit: Array<{ name: string; value: number }>;
  failed: Array<{ id: string; reference: string; description: string; amountMinor: string; failureReason: string | null; createdAt: string }>;
  audit: Array<{ id: string; actorEmail: string; action: string; entity: string; entityId: string | null; ip: string | null; createdAt: string }>;
  integrations: Array<{ bankCode: string; bankName: string; kind: string; mode: string; status: string; latencyMs: number; logoColor: string }>;
};

const VolumeChart = dynamic(() => import("@/components/admin/charts").then((m) => m.VolumeChart), {
  ssr: false,
  loading: () => <div className="h-64 skeleton rounded-xl" />,
});
const TypePieChart = dynamic(() => import("@/components/admin/charts").then((m) => m.TypePieChart), {
  ssr: false,
  loading: () => <div className="h-56 skeleton rounded-xl" />,
});

export default function AdminOverviewPage() {
  const { t } = useI18n();
  const { data, loading } = useApi<Overview>("/api/admin/overview", { pollMs: 60000 });

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-64" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    );
  }

  const stats = data?.stats;

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("Operations overview")}
        subtitle={t("Customers, volume, KYC, cards and ledger integrity.")}
        action={
          <Badge tone={stats?.ledgerBalanced ? "emerald" : "red"}>
            {stats?.ledgerBalanced ? t("Ledger balanced") : t("Ledger mismatch")}
          </Badge>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label={t("Total customers")} value={String(stats?.customers ?? 0)} hint={t("{count} active wallets", { count: stats?.activeAccounts ?? 0 })} icon={<Users className="h-4 w-4" />} />
        <StatCard
          label={t("Customer funds held")}
          value={formatPKR(stats?.custodiedMinor ?? 0)}
          hint={t("Sum of wallet balances")}
          icon={<Wallet className="h-4 w-4" />}
          tone="emerald"
        />
        <StatCard label={t("Total credits")} value={formatPKR(stats?.totalDepositsMinor ?? 0)} hint={t("Completed inflow")} icon={<Landmark className="h-4 w-4" />} />
        <StatCard label={t("Total debits")} value={formatPKR(stats?.totalWithdrawalsMinor ?? 0)} hint={t("Completed outflow")} icon={<ArrowRight className="h-4 w-4" />} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label={t("Transactions posted")} value={String(stats?.transactionCount ?? 0)} hint={t("{count} journal lines", { count: stats?.ledgerLines ?? 0 })} />
        <StatCard label={t("KYC pending")} value={String(stats?.kycPending ?? 0)} hint={t("Needs review")} tone="amber" />
        <StatCard label={t("Card applications")} value={String(stats?.cardApplicationsPending ?? 0)} hint={t("Submitted or under review")} tone="amber" />
        <StatCard label={t("Failed payments")} value={String(stats?.failedCount ?? 0)} hint={t("Monitor and retry")} tone={stats?.failedCount ? "red" : "default"} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader title={t("Transaction volume")} subtitle={t("Last 6 months, completed (PKR)")} />
          <VolumeChart data={data?.volumeSeries ?? []} />
        </Card>

        <Card>
          <CardHeader title={t("Volume by type")} subtitle={t("Completed transactions (PKR)")} />
          <TypePieChart data={data?.typeSplit ?? []} />
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <Card>
          <CardHeader
            title={t("Failed payments")}
            subtitle={t("Needs operations attention")}
            action={
              <Link href="/admin/transactions?status=FAILED" className="text-[11px] text-mint hover:underline">
                {t("Open monitor")}
              </Link>
            }
          />
          <div className="mt-3 divide-y divide-white/5">
            {!data?.failed.length && (
              <p className="flex items-center justify-center gap-2 px-5 py-8 text-xs text-emerald/70">
                <CheckCircle2 className="h-4 w-4" /> {t("No failed payments in this period.")}
              </p>
            )}
            {data?.failed.map((f) => (
              <div key={f.id} className="flex items-center gap-3 px-5 py-2.5">
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12px] text-white">{f.description}</p>
                  <p className="text-[10px] text-white/84">
                    {f.reference} · {f.failureReason ?? t("Unknown reason")}
                  </p>
                </div>
                <span className="text-[12px] font-medium text-white">{formatPKR(f.amountMinor)}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader title={t("Audit trail")} subtitle={t("Latest 10 events")} />
          <div className="mt-3 max-h-[260px] divide-y divide-white/5 overflow-y-auto">
            {data?.audit.map((a) => (
              <div key={a.id} className="px-5 py-2">
                <p className="text-[11px] text-white/95">
                  <span className="font-medium text-mint">{a.action}</span> · {a.entity}
                  {a.entityId ? ` #${a.entityId.slice(-6)}` : ""}
                </p>
                <p className="text-[10px] text-white/84">
                  {a.actorEmail} · {a.ip} · {formatDateTime(a.createdAt)}
                </p>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader
          title={t("Bank integrations")}
          subtitle={t("Every adapter is marked with its real mode")}
          action={<Badge tone="amber">{t("{count} simulated", { count: data?.integrations.filter((i) => i.mode === "SIMULATED").length ?? 0 })}</Badge>}
        />
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-xs">
            <thead>
              <tr className="border-y border-white/6 text-[10px] uppercase tracking-wider text-white/85">
                <th className="px-4 py-2 font-medium">{t("Bank")}</th>
                <th className="px-4 py-2 font-medium">{t("Kind")}</th>
                <th className="px-4 py-2 font-medium">{t("Mode")}</th>
                <th className="px-4 py-2 font-medium">{t("Latency")}</th>
                <th className="px-4 py-2 font-medium">{t("Status")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {data?.integrations.map((i) => (
                <tr key={i.bankCode}>
                  <td className="px-4 py-2">
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full" style={{ background: i.logoColor }} />
                      <span className="text-white/96">{i.bankName}</span>
                    </div>
                  </td>
                  <td className="px-4 py-2 text-white/88">{t(i.kind)}</td>
                  <td className="px-4 py-2">
                    <Badge tone={i.mode === "SIMULATED" ? "amber" : "emerald"}>{t(i.mode)}</Badge>
                  </td>
                  <td className="px-4 py-2 font-mono text-white/88">{i.latencyMs} ms</td>
                  <td className="px-4 py-2">
                    <Badge tone={statusTone(i.status)}>{t(i.status)}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="rounded-xl border border-emerald/20 bg-emerald/6 px-3.5 py-2.5 text-[11px] leading-relaxed text-soft/80">
        {t("The ledger counts every line. A balanced ledger means total debits equal total credits across all journal entries.")}
      </div>
    </div>
  );
}
