"use client";

import { useMemo, useState } from "react";
import { ArrowDownToLine, ArrowUpFromLine, HandCoins, Loader2, LocateFixed, MapPin } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, StatCard } from "@/components/dashboard/widgets";
import { Badge, Card, CardHeader, EmptyState, statusTone } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { useApi } from "@/lib/use-api";
import { api, ApiError, newIdempotencyKey } from "@/lib/api-client";
import { useI18n } from "@/components/i18n/language-provider";
import { formatDateTime, formatPKR } from "@/lib/utils";

type CashData = {
  wallet: { availableMinor: string; heldMinor: string } | null;
  agents: Array<{
    id: string;
    agentCode: string;
    businessName: string;
    city: string;
    area: string | null;
    address: string | null;
    status: string;
    lat: number | null;
    lng: number | null;
    commissionBps: number;
    cashAvailable: boolean;
  }>;
  requests: Array<{
    id: string;
    reference: string;
    code: string;
    type: string;
    amountMinor: string;
    feeMinor: string;
    status: string;
    agent: { businessName: string; city: string } | null;
    expiresAt: string;
    createdAt: string;
  }>;
};

function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = (v: number) => (v * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export default function CashPage() {
  const { t } = useI18n();
  const [city, setCity] = useState("");
  const { data, loading, reload } = useApi<CashData>(`/api/cash${city ? `?city=${encodeURIComponent(city)}` : ""}`);
  const [type, setType] = useState<"DEPOSIT" | "WITHDRAWAL">("DEPOSIT");
  const [amount, setAmount] = useState("");
  const [pin, setPin] = useState("");
  const [agentId, setAgentId] = useState("");
  const [busy, setBusy] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);

  const agents = useMemo(() => {
    const list = [...(data?.agents ?? [])];
    if (coords) {
      list.sort((a, b) => {
        if (!a.lat || !a.lng) return 1;
        if (!b.lat || !b.lng) return -1;
        return distanceKm(coords, { lat: a.lat, lng: a.lng }) - distanceKm(coords, { lat: b.lat, lng: b.lng });
      });
    }
    return list;
  }, [data?.agents, coords]);

  function locate() {
    if (!navigator.geolocation) return toast.error(t("Location is not available in this browser."));
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setCoords({ lat: position.coords.latitude, lng: position.coords.longitude });
        toast.success(t("Agents sorted by distance"));
      },
      () => toast.error(t("Location permission was not granted."))
    );
  }

  async function create() {
    if (!amount) return toast.error(t("Enter an amount."));
    if (type === "WITHDRAWAL" && pin.length !== 4) return toast.error(t("Enter your transaction PIN."));
    setBusy(true);
    try {
      const result = await api.post<{ code: string; reference: string }>("/api/cash", {
        type,
        amount,
        pin: type === "WITHDRAWAL" ? pin : undefined,
        agentId: agentId || undefined,
        idempotencyKey: newIdempotencyKey("cash"),
      });
      toast.success(t("Request created. Code {code}", { code: result.code }));
      setAmount("");
      setPin("");
      reload(true);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t("Could not create the request."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("cash.title")}
        subtitle={t("cash.subtitle")}
        action={<Button variant="outline" size="sm" onClick={locate}><LocateFixed className="h-3.5 w-3.5" /> {t("Near me")}</Button>}
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label={t("Available")} value={formatPKR(data?.wallet?.availableMinor ?? "0")} hint={t("Wallet balance")} tone="emerald" />
        <StatCard label={t("On hold")} value={formatPKR(data?.wallet?.heldMinor ?? "0")} hint={t("Cash out requests")} />
        <StatCard label={t("Pending requests")} value={String(data?.requests.filter((r) => r.status === "PENDING").length ?? 0)} hint={t("Show the code to an agent")} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
        <Card className="p-5">
          <CardHeader title={t("Create a cash request")} subtitle={t("Choose cash in to deposit, or cash out to withdraw.")} />
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              onClick={() => setType("DEPOSIT")}
              className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                type === "DEPOSIT" ? "border-emerald/40 bg-emerald/12 text-mint" : "border-white/10 text-white/90"
              }`}
            >
              <ArrowDownToLine className="h-4 w-4" /> {t("cash.deposit")}
            </button>
            <button
              onClick={() => setType("WITHDRAWAL")}
              className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                type === "WITHDRAWAL" ? "border-emerald/40 bg-emerald/12 text-mint" : "border-white/10 text-white/90"
              }`}
            >
              <ArrowUpFromLine className="h-4 w-4" /> {t("cash.withdrawal")}
            </button>
          </div>
          <div className="mt-4 space-y-3">
            <Field label={t("Amount (PKR)")} hint={t("Minimum PKR 100.00 · maximum PKR 50,000.00")}>
              <Input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="5,000.00" />
            </Field>
            <Field label={t("Agent (optional)")} hint={t("Leave empty to let any active agent accept.")}>
              <select value={agentId} onChange={(e) => setAgentId(e.target.value)} className="h-11 w-full rounded-xl border border-white/10 bg-ink-2 px-3 text-sm text-white">
                <option value="">{t("Any active agent")}</option>
                {agents.map((a) => <option key={a.id} value={a.id}>{a.businessName} · {a.city}</option>)}
              </select>
            </Field>
            {type === "WITHDRAWAL" && (
              <Field label={t("common.pin")} hint={t("The amount is held until an agent confirms.")}>
                <Input value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))} type="password" inputMode="numeric" maxLength={4} placeholder="••••" />
              </Field>
            )}
            <Button className="w-full" onClick={create} disabled={busy}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <HandCoins className="h-4 w-4" />} {t("Create request")}
            </Button>
            <p className="text-[11px] text-white/85">
              {t("common.simulated")}: {t("no cash moves until an agent confirms the code in the agent console.")}
            </p>
          </div>
        </Card>

        <Card>
          <CardHeader
            title={t("cash.findAgent")}
            subtitle={t("{count} active agent(s)", { count: agents.length })}
            action={
              <div className="flex gap-2">
                <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder={t("City")} className="h-9 w-28 text-xs" />
              </div>
            }
          />
          {loading && !data ? (
            <div className="space-y-2 p-4">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton h-16 rounded-xl" />)}</div>
          ) : !agents.length ? (
            <EmptyState icon={<MapPin className="h-5 w-5" />} title={t("No agents found")} description={t("Try another city.")} />
          ) : (
            <ul className="mt-3 divide-y divide-white/5">
              {agents.map((a) => (
                <li key={a.id} className="flex items-start gap-3 px-5 py-3.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald/20 bg-emerald/10 text-mint"><HandCoins className="h-4 w-4" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium text-white">{a.businessName}</p>
                    <p className="text-[11px] text-white/86">{a.area ? `${a.area}, ` : ""}{a.city} · {a.agentCode}</p>
                    <p className="text-[10px] text-white/84">{t("Commission")} {a.commissionBps / 100}%</p>
                  </div>
                  <div className="text-right">
                    <Badge tone={a.cashAvailable ? "emerald" : "amber"}>{a.cashAvailable ? t("CASH READY") : t("LIMITED")}</Badge>
                    {coords && a.lat && a.lng && <p className="mt-1 text-[10px] text-white/84">{distanceKm(coords, { lat: a.lat, lng: a.lng }).toFixed(1)} km</p>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card>
        <CardHeader title={t("cash.requests")} subtitle={t("Show the 6 digit code to the agent.")} />
        {!data?.requests.length ? (
          <EmptyState icon={<HandCoins className="h-5 w-5" />} title={t("No cash requests")} description={t("Create one to get a reference code.")} />
        ) : (
          <ul className="mt-3 divide-y divide-white/5">
            {data.requests.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] text-white">{r.type === "DEPOSIT" ? t("Cash in") : t("Cash out")} · {formatPKR(r.amountMinor)}</p>
                  <p className="text-[11px] text-white/86">{r.reference} · {formatDateTime(r.createdAt)}</p>
                  {r.agent && <p className="text-[10px] text-white/84">{r.agent.businessName} · {r.agent.city}</p>}
                </div>
                {r.status === "PENDING" && (
                  <div className="rounded-lg border border-emerald/25 bg-emerald/10 px-3 py-1.5 text-center">
                    <p className="text-[9px] uppercase tracking-wider text-white/86">{t("Code")}</p>
                    <p className="font-mono text-sm font-bold tracking-[0.2em] text-mint">{r.code}</p>
                  </div>
                )}
                <Badge tone={statusTone(r.status)}>{t(r.status)}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
