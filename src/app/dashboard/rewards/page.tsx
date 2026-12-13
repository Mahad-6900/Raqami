"use client";

import { useState } from "react";
import { Gift, Loader2, Sparkles, Star, Ticket } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, StatCard } from "@/components/dashboard/widgets";
import { Badge, Card, CardHeader, EmptyState } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { useApi } from "@/lib/use-api";
import { api, ApiError } from "@/lib/api-client";
import { useI18n } from "@/components/i18n/language-provider";
import { formatDateTime, formatPKR } from "@/lib/utils";

type Campaign = {
  id: string;
  code: string;
  title: string;
  description: string;
  kind: string;
  rewardPoints: number;
  cashbackMinor: string;
  minSpendMinor: string;
  endsAt: string;
  redeemed: boolean;
};

type RewardData = {
  points: number;
  lifetimePoints: number;
  tier: string;
  campaigns: Campaign[];
  history: Array<{ id: string; points: number; cashbackMinor: string; kind: string; description: string; createdAt: string }>;
};

export default function RewardsPage() {
  const { t } = useI18n();
  const { data, loading, reload } = useApi<RewardData>("/api/rewards");
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [pin, setPin] = useState("");
  const [points, setPoints] = useState("");
  const [busy, setBusy] = useState(false);

  async function claim() {
    if (!campaign || pin.length !== 4) return toast.error(t("Enter your transaction PIN."));
    setBusy(true);
    try {
      const result = await api.post<{ pointsAwarded: number; cashbackMinor: string }>("/api/rewards", {
        action: "campaign",
        campaignId: campaign.id,
        pin,
      });
      toast.success(t("Offer claimed. {cashback} {points}", {
        cashback: result.cashbackMinor !== "0" ? formatPKR(result.cashbackMinor) : "",
        points: result.pointsAwarded ? `+${result.pointsAwarded} ${t("points")}` : "",
      }));
      setCampaign(null);
      setPin("");
      reload(true);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t("Could not claim the offer."));
    } finally {
      setBusy(false);
    }
  }

  async function redeem() {
    const value = Number(points);
    if (!value || value < 100) return toast.error(t("Redeem at least 100 points."));
    if (pin.length !== 4) return toast.error(t("Enter your transaction PIN."));
    setBusy(true);
    try {
      const result = await api.post<{ cashbackMinor: string }>("/api/rewards", {
        action: "points",
        points: value,
        pin,
      });
      toast.success(t("{amount} added to your wallet", { amount: formatPKR(result.cashbackMinor) }));
      setPoints("");
      setPin("");
      reload(true);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t("Could not redeem the points."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader title={t("rewards.title")} subtitle={t("rewards.subtitle")} />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label={t("rewards.points")} value={String(data?.points ?? 0)} hint={`${t(data?.tier ?? "BRONZE")} ${t("tier")}`} tone="emerald" icon={<Star className="h-4 w-4" />} />
        <StatCard label={t("Lifetime points")} value={String(data?.lifetimePoints ?? 0)} hint={t("All earned points")} />
        <StatCard label={t("Value")} value={formatPKR((data?.points ?? 0) * 10)} hint={t("1 point = PKR 0.10")} />
      </div>

      {campaign && (
        <Card className="border-emerald/25 p-5">
          <CardHeader title={t(campaign.title)} subtitle={t(campaign.description)} action={<Badge tone="emerald">{t(campaign.kind)}</Badge>} />
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-white/8 bg-ink/40 p-3 text-center">
              <p className="text-[10px] uppercase tracking-wider text-white/85">{t("Cashback")}</p>
              <p className="mt-1 text-sm font-semibold text-mint">{formatPKR(campaign.cashbackMinor)}</p>
            </div>
            <div className="rounded-xl border border-white/8 bg-ink/40 p-3 text-center">
              <p className="text-[10px] uppercase tracking-wider text-white/85">{t("Points")}</p>
              <p className="mt-1 text-sm font-semibold text-white">+{campaign.rewardPoints}</p>
            </div>
            <Field label={t("common.pin")}>
              <Input value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))} type="password" inputMode="numeric" maxLength={4} placeholder="••••" />
            </Field>
          </div>
          <div className="mt-3 flex gap-2">
            <Button onClick={claim} disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Gift className="h-4 w-4" />} {t("Claim offer")}</Button>
            <Button variant="ghost" onClick={() => { setCampaign(null); setPin(""); }}>{t("common.cancel")}</Button>
          </div>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-[1.3fr_0.7fr]">
        <Card>
          <CardHeader title={t("rewards.offers")} subtitle={t("Active campaigns. Cashback is credited through the ledger.")} />
          {loading && !data ? (
            <div className="space-y-2 p-4">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton h-20 rounded-xl" />)}</div>
          ) : !data?.campaigns.length ? (
            <EmptyState icon={<Ticket className="h-5 w-5" />} title={t("No active offers")} description={t("Check back soon for new campaigns.")} />
          ) : (
            <ul className="mt-3 divide-y divide-white/5">
              {data.campaigns.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald/20 bg-emerald/10 text-mint"><Sparkles className="h-5 w-5" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold text-white">{t(c.title)}</p>
                    <p className="text-[11px] leading-relaxed text-white/86">{t(c.description)}</p>
                    <p className="mt-0.5 text-[10px] text-white/80">{t("Ends")} {formatDateTime(c.endsAt)} · {t("Code")} {c.code}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[12px] font-semibold text-mint">{c.cashbackMinor !== "0" ? formatPKR(c.cashbackMinor) : `+${c.rewardPoints} pts`}</p>
                    <Button size="sm" variant={c.redeemed ? "secondary" : "primary"} disabled={c.redeemed} onClick={() => { setCampaign(c); setPin(""); }} className="mt-1">
                      {c.redeemed ? t("Claimed") : t("Claim")}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          <CardHeader title={t("Redeem points")} subtitle={t("100 points = PKR 10.00")} />
          <div className="mt-4 space-y-3">
            <Field label={t("Points")}><Input value={points} onChange={(e) => setPoints(e.target.value.replace(/\D/g, ""))} inputMode="numeric" placeholder="500" /></Field>
            <Field label={t("common.pin")}><Input value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))} type="password" inputMode="numeric" maxLength={4} placeholder="••••" /></Field>
            <Button className="w-full" onClick={redeem} disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Gift className="h-4 w-4" />} {t("Redeem to wallet")}</Button>
            <p className="text-[11px] leading-relaxed text-white/85">{t("Cashback posts as a reward transaction. It never changes a balance without a balanced ledger entry.")}</p>
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader title={t("rewards.history")} subtitle={t("Latest 20 reward movements")} />
        {!data?.history.length ? (
          <EmptyState icon={<Star className="h-5 w-5" />} title={t("No reward history")} description={t("Claim an offer to start.")} />
        ) : (
          <ul className="mt-3 divide-y divide-white/5">
            {data.history.map((h) => (
              <li key={h.id} className="flex items-center justify-between gap-3 px-5 py-3 text-xs">
                <div>
                  <p className="text-white/96">{t(h.description)}</p>
                  <p className="text-[10px] text-white/84">{formatDateTime(h.createdAt)} · {t(h.kind)}</p>
                </div>
                <div className="text-right">
                  {h.cashbackMinor !== "0" && <p className="font-semibold text-mint">{formatPKR(h.cashbackMinor)}</p>}
                  {h.points !== 0 && <p className="text-[10px] text-white/86">{h.points > 0 ? "+" : ""}{h.points} {t("points")}</p>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
