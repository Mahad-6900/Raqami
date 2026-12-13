"use client";

import { useState } from "react";
import {
  CalendarClock,
  HandCoins,
  Loader2,
  Megaphone,
  Plus,
  QrCode,
  Store,
  Ticket,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader, StatCard } from "@/components/dashboard/widgets";
import { Badge, Card, CardHeader, EmptyState, Tabs, TabsContent, TabsList, TabsTrigger, statusTone } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { useApi } from "@/lib/use-api";
import { api, ApiError } from "@/lib/api-client";
import { useI18n } from "@/components/i18n/language-provider";
import { formatDateTime, formatPKR } from "@/lib/utils";

type ServicesData = {
  stats: {
    activeAgents: number;
    activeMerchants: number;
    qrVolumeMinor: string;
    openTickets: number;
    activeCampaigns: number;
    pendingCash: number;
  };
  agents: Array<{ id: string; agentCode: string; businessName: string; city: string; area: string | null; status: string; cashBalanceMinor: string; commissionBps: number; user: { fullName: string; email: string } }>;
  merchants: Array<{ id: string; businessName: string; category: string; city: string; status: string; qrCode: string; user: { fullName: string; email: string } }>;
  qrPayments: Array<{ id: string; reference: string; amountMinor: string; status: string; createdAt: string }>;
  tickets: Array<{ id: string; reference: string; subject: string; category: string; status: string; priority: string; customer: string; email: string; updatedAt: string }>;
  campaigns: Array<{ id: string; code: string; title: string; kind: string; status: string; rewardPoints: number; cashbackMinor: string; startsAt: string; endsAt: string }>;
  schedules: Array<{ id: string; type: string; frequency: string; amountMinor: string; status: string; nextRunAt: string; failureReason: string | null }>;
  cashRequests: Array<{ id: string; reference: string; type: string; amountMinor: string; status: string; customer: string; agent: string | null; createdAt: string }>;
};

type DisputeData = {
  disputes: Array<{ id: string; reference: string; transactionId: string; reason: string; amountMinor: string; status: string; customer: string; email: string; resolutionNote: string | null; createdAt: string }>;
};

const today = new Date();
const inDays = (days: number) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);

export default function AdminServicesPage() {
  const { t } = useI18n();
  const { data, loading, reload } = useApi<ServicesData>("/api/admin/services");
  const disputesApi = useApi<DisputeData>("/api/admin/disputes");
  const [busy, setBusy] = useState<string | null>(null);
  const [showCampaign, setShowCampaign] = useState(false);
  const [campaign, setCampaign] = useState({
    code: "",
    title: "",
    description: "",
    kind: "CASHBACK",
    rewardPoints: "100",
    cashback: "100",
    startsAt: today.toISOString().slice(0, 10),
    endsAt: inDays(30),
    maxRedemptions: "1000",
  });

  async function update(entity: string, id: string, status: string) {
    setBusy(id + status);
    try {
      await api.patch("/api/admin/services", { entity, id, status });
      toast.success(t("Record updated"));
      reload(true);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t("Could not update."));
    } finally {
      setBusy(null);
    }
  }

  async function updateTicket(id: string, status: string) {
    setBusy(id + status);
    try {
      await api.patch("/api/admin/services", { entity: "TICKET", id, status });
      toast.success(t("Ticket updated"));
      reload(true);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t("Could not update the ticket."));
    } finally {
      setBusy(null);
    }
  }

  async function createCampaign() {
    setBusy("campaign");
    try {
      await api.post("/api/admin/services", {
        ...campaign,
        rewardPoints: Number(campaign.rewardPoints),
        maxRedemptions: Number(campaign.maxRedemptions),
        startsAt: new Date(campaign.startsAt).toISOString(),
        endsAt: new Date(campaign.endsAt).toISOString(),
        status: "ACTIVE",
      });
      toast.success(t("Campaign created"));
      setShowCampaign(false);
      reload(true);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t("Could not create the campaign."));
    } finally {
      setBusy(null);
    }
  }

  async function updateDispute(id: string, status: string) {
    setBusy(id + status);
    try {
      await api.patch("/api/admin/disputes", { id, status });
      toast.success(t("Dispute updated"));
      disputesApi.reload(true);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t("Could not update the dispute."));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader title={t("admin.services")} subtitle={t("admin.servicesSubtitle")} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard label={t("Active agents")} value={String(data?.stats.activeAgents ?? 0)} hint={t("{count} pending cash request(s)", { count: data?.stats.pendingCash ?? 0 })} tone="emerald" />
        <StatCard label={t("Merchants")} value={String(data?.stats.activeMerchants ?? 0)} hint={t("Active QR merchants")} />
        <StatCard label={t("QR volume")} value={formatPKR(data?.stats.qrVolumeMinor ?? "0")} hint={t("Last 20 payments")} />
        <StatCard label={t("Open tickets")} value={String(data?.stats.openTickets ?? 0)} hint={t("Support queue")} tone={data?.stats.openTickets ? "amber" : "default"} />
        <StatCard label={t("Campaigns")} value={String(data?.stats.activeCampaigns ?? 0)} hint={t("Active offers")} />
        <StatCard label={t("Disputes")} value={String(disputesApi.data?.disputes.length ?? 0)} hint={t("Latest 30")} />
      </div>

      <Tabs defaultValue="agents">
        <TabsList>
          <TabsTrigger value="agents">{t("Agents")}</TabsTrigger>
          <TabsTrigger value="merchants">{t("Merchants")}</TabsTrigger>
          <TabsTrigger value="tickets">{t("Support")}</TabsTrigger>
          <TabsTrigger value="campaigns">{t("Campaigns")}</TabsTrigger>
          <TabsTrigger value="disputes">{t("Disputes")}</TabsTrigger>
          <TabsTrigger value="schedules">{t("Schedules")}</TabsTrigger>
        </TabsList>

        <TabsContent value="agents" className="mt-4">
          <Card>
            <CardHeader title={t("Agent network")} subtitle={t("Approve, suspend or review agent cash.")} />
            {loading && !data ? <div className="space-y-2 p-4">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton h-14 rounded-lg" />)}</div> : !data?.agents.length ? <EmptyState icon={<HandCoins className="h-5 w-5" />} title={t("No agents")} /> : (
              <ul className="mt-3 divide-y divide-white/5">
                {data.agents.map((agent) => (
                  <li key={agent.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-medium text-white">{agent.businessName} <span className="text-white/85">· {agent.agentCode}</span></p>
                      <p className="text-[11px] text-white/86">{agent.city}{agent.area ? ` · ${agent.area}` : ""} · {agent.user.email}</p>
                      <p className="text-[10px] text-white/84">{t("Cash")} {formatPKR(agent.cashBalanceMinor)} · {t("Commission")} {agent.commissionBps / 100}%</p>
                    </div>
                    <Badge tone={statusTone(agent.status)}>{t(agent.status)}</Badge>
                    <div className="flex gap-1">
                      {agent.status !== "ACTIVE" && <Button size="sm" onClick={() => update("AGENT", agent.id, "ACTIVE")} disabled={busy !== null}>{t("Approve")}</Button>}
                      {agent.status === "ACTIVE" && <Button size="sm" variant="danger" onClick={() => update("AGENT", agent.id, "SUSPENDED")} disabled={busy !== null}>Suspend</Button>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="merchants" className="mt-4">
          <Card>
            <CardHeader title={t("Merchants")} subtitle={t("Review merchant QR access.")} />
            {!data?.merchants.length ? <EmptyState icon={<Store className="h-5 w-5" />} title={t("No merchants")} /> : (
              <ul className="mt-3 divide-y divide-white/5">
                {data.merchants.map((merchant) => (
                  <li key={merchant.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-medium text-white">{merchant.businessName}</p>
                      <p className="text-[11px] text-white/86">{merchant.category} · {merchant.city} · {merchant.user.email}</p>
                      <p className="font-mono text-[10px] text-white/84">{merchant.qrCode}</p>
                    </div>
                    <Badge tone={statusTone(merchant.status)}>{t(merchant.status)}</Badge>
                    <div className="flex gap-1">
                      {merchant.status !== "ACTIVE" ? <Button size="sm" onClick={() => update("MERCHANT", merchant.id, "ACTIVE")} disabled={busy !== null}>{t("Activate")}</Button> : <Button size="sm" variant="danger" onClick={() => update("MERCHANT", merchant.id, "SUSPENDED")} disabled={busy !== null}>Suspend</Button>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="tickets" className="mt-4">
          <Card>
            <CardHeader title={t("Support queue")} subtitle={t("Resolve tickets and notify the customer.")} />
            {!data?.tickets.length ? <EmptyState icon={<Ticket className="h-5 w-5" />} title={t("No tickets")} /> : (
              <ul className="mt-3 divide-y divide-white/5">
                {data.tickets.map((ticket) => (
                  <li key={ticket.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-medium text-white">{ticket.subject}</p>
                      <p className="text-[11px] text-white/86">{ticket.customer} · {ticket.category} · {ticket.reference}</p>
                      <p className="text-[10px] text-white/84">{t("Updated")} {formatDateTime(ticket.updatedAt)}</p>
                    </div>
                    <Badge tone={statusTone(ticket.status)}>{t(ticket.status)}</Badge>
                    <div className="flex gap-1">
                      {ticket.status !== "RESOLVED" && <Button size="sm" onClick={() => updateTicket(ticket.id, "RESOLVED")} disabled={busy !== null}>{t("Resolve")}</Button>}
                      {ticket.status !== "CLOSED" && <Button size="sm" variant="secondary" onClick={() => updateTicket(ticket.id, "CLOSED")} disabled={busy !== null}>{t("Close")}</Button>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="campaigns" className="mt-4 space-y-4">
          <div className="flex justify-end">
            <Button size="sm" onClick={() => setShowCampaign((v) => !v)}><Plus className="h-3.5 w-3.5" /> {t("New campaign")}</Button>
          </div>
          {showCampaign && (
            <Card className="p-5">
              <CardHeader title={t("New campaign")} subtitle={t("Cashback and points are credited through the rewards ledger.")} />
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <Field label={t("Code")}><Input value={campaign.code} onChange={(e) => setCampaign({ ...campaign, code: e.target.value.toUpperCase() })} placeholder="SUMMER50" /></Field>
                <Field label={t("Title")}><Input value={campaign.title} onChange={(e) => setCampaign({ ...campaign, title: e.target.value })} placeholder="Summer cashback" /></Field>
                <Field label={t("Kind")}>
                  <select value={campaign.kind} onChange={(e) => setCampaign({ ...campaign, kind: e.target.value })} className="h-11 w-full rounded-xl border border-white/10 bg-ink-2 px-3 text-sm text-white">
                    <option value="CASHBACK">{t("Cashback")}</option>
                    <option value="POINTS">{t("Points")}</option>
                  </select>
                </Field>
                <Field label={t("Description")} className="sm:col-span-3"><Input value={campaign.description} onChange={(e) => setCampaign({ ...campaign, description: e.target.value })} /></Field>
                <Field label={t("Cashback (PKR)")}><Input value={campaign.cashback} onChange={(e) => setCampaign({ ...campaign, cashback: e.target.value })} /></Field>
                <Field label={t("Points")}><Input value={campaign.rewardPoints} onChange={(e) => setCampaign({ ...campaign, rewardPoints: e.target.value.replace(/\D/g, "") })} /></Field>
                <Field label={t("Max redemptions")}><Input value={campaign.maxRedemptions} onChange={(e) => setCampaign({ ...campaign, maxRedemptions: e.target.value.replace(/\D/g, "") })} /></Field>
                <Field label={t("Starts")}><Input type="date" value={campaign.startsAt} onChange={(e) => setCampaign({ ...campaign, startsAt: e.target.value })} /></Field>
                <Field label={t("Ends")}><Input type="date" value={campaign.endsAt} onChange={(e) => setCampaign({ ...campaign, endsAt: e.target.value })} /></Field>
              </div>
              <div className="mt-4 flex gap-2">
                <Button onClick={createCampaign} disabled={busy !== null}>{busy === "campaign" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Megaphone className="h-4 w-4" />} {t("Create campaign")}</Button>
                <Button variant="ghost" onClick={() => setShowCampaign(false)}>{t("Cancel")}</Button>
              </div>
            </Card>
          )}
          <Card>
            <CardHeader title={t("Campaigns")} subtitle={t("Activate, pause or end an offer.")} />
            {!data?.campaigns.length ? <EmptyState icon={<Megaphone className="h-5 w-5" />} title={t("No campaigns")} /> : (
              <ul className="mt-3 divide-y divide-white/5">
                {data.campaigns.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-medium text-white">{c.title} <span className="text-white/84">· {c.code}</span></p>
                      <p className="text-[11px] text-white/86">{t(c.kind)} · {c.cashbackMinor !== "0" ? formatPKR(c.cashbackMinor) : t("{count} points", { count: c.rewardPoints })} · {t("until")} {formatDateTime(c.endsAt)}</p>
                    </div>
                    <Badge tone={statusTone(c.status)}>{t(c.status)}</Badge>
                    <Button size="sm" variant={c.status === "ACTIVE" ? "danger" : "primary"} onClick={() => update("CAMPAIGN", c.id, c.status === "ACTIVE" ? "PAUSED" : "ACTIVE")} disabled={busy !== null}>
                      {c.status === "ACTIVE" ? t("Pause") : t("Activate")}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="disputes" className="mt-4">
          <Card>
            <CardHeader title={t("Disputes")} subtitle={t("Approve or reject a transaction dispute. A refund still needs the refund flow.")} />
            {!disputesApi.data?.disputes.length ? <EmptyState icon={<Ticket className="h-5 w-5" />} title={t("No disputes")} /> : (
              <ul className="mt-3 divide-y divide-white/5">
                {disputesApi.data.disputes.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-medium text-white">{d.reason}</p>
                      <p className="text-[11px] text-white/86">{d.customer} · {d.reference} · {formatPKR(d.amountMinor)}</p>
                      <p className="text-[10px] text-white/84">{formatDateTime(d.createdAt)}</p>
                    </div>
                    <Badge tone={statusTone(d.status)}>{t(d.status)}</Badge>
                    <div className="flex gap-1">
                      <Button size="sm" onClick={() => updateDispute(d.id, "APPROVED")} disabled={busy !== null}>{t("Approve")}</Button>
                      <Button size="sm" variant="danger" onClick={() => updateDispute(d.id, "REJECTED")} disabled={busy !== null}>{t("Reject")}</Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="schedules" className="mt-4">
          <Card>
            <CardHeader title={t("Scheduled payments")} subtitle={t("Monitor upcoming and failed runs.")} />
            {!data?.schedules.length ? <EmptyState icon={<CalendarClock className="h-5 w-5" />} title={t("No schedules")} /> : (
              <ul className="mt-3 divide-y divide-white/5">
                {data.schedules.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 px-5 py-3 text-xs">
                    <div>
                      <p className="text-white/96">{t(s.type)} · {t(s.frequency)} · {formatPKR(s.amountMinor)}</p>
                      <p className="text-[10px] text-white/84">{t("Next")} {formatDateTime(s.nextRunAt)}</p>
                      {s.failureReason && <p className="text-[10px] text-white">{s.failureReason}</p>}
                    </div>
                    <Badge tone={statusTone(s.status)}>{t(s.status)}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </TabsContent>
      </Tabs>

      <Card>
        <CardHeader title={t("Recent cash requests")} subtitle={t("Latest 25 requests across the agent network.")} />
        {!data?.cashRequests.length ? <EmptyState icon={<QrCode className="h-5 w-5" />} title={t("No cash requests")} /> : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-xs">
              <thead><tr className="border-y border-white/6 text-[10px] uppercase tracking-wider text-white/85">
                <th className="px-4 py-2">{t("Reference")}</th><th className="px-4 py-2">{t("Customer")}</th><th className="px-4 py-2">{t("Agent")}</th><th className="px-4 py-2">{t("Type")}</th><th className="px-4 py-2">{t("Amount")}</th><th className="px-4 py-2">{t("Status")}</th>
              </tr></thead>
              <tbody className="divide-y divide-white/5">
                {data.cashRequests.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-2 font-mono text-[10px] text-white/89">{r.reference}</td>
                    <td className="px-4 py-2 text-white/94">{r.customer}</td>
                    <td className="px-4 py-2 text-white/89">{r.agent ?? t("Any agent")}</td>
                    <td className="px-4 py-2 text-white/91">{t(r.type)}</td>
                    <td className="px-4 py-2 text-white/96">{formatPKR(r.amountMinor)}</td>
                    <td className="px-4 py-2"><Badge tone={statusTone(r.status)}>{t(r.status)}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
