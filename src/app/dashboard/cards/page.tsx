"use client";

import { useEffect, useState } from "react";
import {
  CreditCard,
  Eye,
  Globe2,
  Lock,
  Plus,
  RefreshCw,
  Repeat2,
  Settings2,
  Snowflake,
  Store,
  Wifi,
} from "lucide-react";
import { toast } from "sonner";
import DebitCard from "@/components/banking/debit-card";
import { useI18n } from "@/components/i18n/language-provider";
import { PageHeader } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import {
  Badge,
  Card,
  CardHeader,
  Dialog,
  DialogContent,
  EmptyState,
  Skeleton,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  statusTone,
} from "@/components/ui/primitives";
import { api, ApiError } from "@/lib/api-client";
import { useApi } from "@/lib/use-api";
import { formatDateTime, formatPKR, toMinor } from "@/lib/utils";

type CardItem = {
  id: string;
  holderName: string;
  maskedNumber: string;
  last4: string;
  expiryMonth: number;
  expiryYear: number;
  network: string;
  cardType: string;
  tier: string;
  status: string;
  dailyLimitMinor: string;
  monthlyLimitMinor: string;
  onlinePayments: boolean;
  internationalPayments: boolean;
  contactless: boolean;
  createdAt: string;
  transactions: Array<{ id: string; merchant: string; amountMinor: string; status: string; createdAt: string }>;
};

type Application = {
  id: string;
  reference: string;
  fullName: string;
  city: string;
  deliveryAddress: string;
  postalCode: string;
  contactNumber: string;
  cardType: string;
  tier: string;
  status: string;
  reviewNote: string | null;
  createdAt: string;
};

type Response = {
  cards: CardItem[];
  applications: Application[];
  tiers: Record<string, { label: string; dailyLimit: number; monthlyLimit: number }>;
};

const APP_STAGES = ["SUBMITTED", "UNDER_REVIEW", "APPROVED", "DISPATCHED", "DELIVERED"];

export default function CardsPage() {
  const { t } = useI18n();
  const { data, loading, reload } = useApi<Response>("/api/cards");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [busy, setBusy] = useState(false);
  const [applyOpen, setApplyOpen] = useState(false);
  const [limitsOpen, setLimitsOpen] = useState(false);

  const cards = data?.cards ?? [];
  const selected =
    cards.find((c) => c.id === selectedId) ?? cards.find((c) => c.status === "ACTIVE") ?? cards[0] ?? null;

  const [applyForm, setApplyForm] = useState({
    fullName: "",
    deliveryAddress: "",
    city: "",
    postalCode: "",
    contactNumber: "",
    cardType: "VIRTUAL",
    tier: "CLASSIC",
  });
  const [dailyLimit, setDailyLimit] = useState("100000");
  const [monthlyLimit, setMonthlyLimit] = useState("2000000");

  useEffect(() => {
    if (selected && !limitsOpen) {
      setDailyLimit(String(Number(selected.dailyLimitMinor) / 100));
      setMonthlyLimit(String(Number(selected.monthlyLimitMinor) / 100));
    }
  }, [selected?.id, limitsOpen, selected]);

  async function cardAction(action: string) {
    if (!selected) return;
    setBusy(true);
    try {
      await api.patch(`/api/cards/${selected.id}`, { action });
      toast.success(t("Card action completed"));
      await reload(true);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Action failed."));
    } finally {
      setBusy(false);
    }
  }

  async function saveLimits() {
    if (!selected) return;
    setBusy(true);
    try {
      await api.patch(`/api/cards/${selected.id}`, {
        action: "SET_LIMITS",
        dailyLimit,
        monthlyLimit,
      });
      toast.success(t("Card limits updated"));
      setLimitsOpen(false);
      await reload(true);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Could not update limits."));
    } finally {
      setBusy(false);
    }
  }

  async function togglePermission(key: "onlinePayments" | "internationalPayments" | "contactless", value: boolean) {
    if (!selected) return;
    const next = {
      onlinePayments: selected.onlinePayments,
      internationalPayments: selected.internationalPayments,
      contactless: selected.contactless,
      [key]: value,
    };
    try {
      await api.patch(`/api/cards/${selected.id}`, { action: "SET_PERMISSIONS", ...next });
      toast.success(t("Card permissions updated"));
      await reload(true);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Could not update permissions."));
    }
  }

  async function submitApplication(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const result = await api.post<{ reference: string }>("/api/cards", applyForm);
      toast.success(t("Application submitted"), { description: `${t("Reference")} ${result.reference}` });
      setApplyOpen(false);
      await reload(true);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Application failed."));
    } finally {
      setBusy(false);
    }
  }

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-64 rounded-2xl" />
          <Skeleton className="h-64 rounded-2xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("My cards")}
        subtitle={t("Virtual and physical cards with a 3D flip, limits and one-tap freeze controls.")}
        action={
          <Button size="sm" onClick={() => setApplyOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> {t("Apply for a card")}
          </Button>
        }
      />

      <div className="rounded-xl border border-emerald/20 bg-emerald/6 px-3.5 py-2.5 text-[11px] leading-relaxed text-soft/80">
        {t("Card details stay masked. The full card number and CVV are never stored or shown.")}
      </div>

      <Tabs defaultValue="cards">
        <TabsList className="max-w-md">
          <TabsTrigger value="cards">{t("Cards")} ({cards.length})</TabsTrigger>
          <TabsTrigger value="applications">{t("Applications")} ({data?.applications.length ?? 0})</TabsTrigger>
        </TabsList>

        <TabsContent value="cards" className="mt-4">
          {!cards.length ? (
            <Card>
              <EmptyState
                icon={<CreditCard className="h-5 w-5" />}
                title={t("No cards yet")}
                description={t("Apply for a virtual card to pay online, or a physical card for delivery.")}
                action={<Button size="sm" onClick={() => setApplyOpen(true)}>{t("Apply for a card")}</Button>}
              />
            </Card>
          ) : (
            <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
              <div className="space-y-4">
                <div>
                  <DebitCard
                    holderName={selected?.holderName ?? ""}
                    maskedNumber={selected?.maskedNumber ?? ""}
                    expiryMonth={selected?.expiryMonth ?? 1}
                    expiryYear={selected?.expiryYear ?? 2030}
                    tier={selected?.tier}
                    network={selected?.network}
                    status={selected?.status}
                    flipped={flipped}
                  />
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Button variant="secondary" size="sm" onClick={() => setFlipped((v) => !v)}>
                      <Repeat2 className="h-3.5 w-3.5" /> {t("Flip card")}
                    </Button>
                    {selected?.status === "ACTIVE" && (
                      <Button variant="outline" size="sm" loading={busy} onClick={() => cardAction("FREEZE")}>
                        <Snowflake className="h-3.5 w-3.5" /> {t("Freeze")}
                      </Button>
                    )}
                    {selected?.status === "FROZEN" && (
                      <Button variant="outline" size="sm" loading={busy} onClick={() => cardAction("UNFREEZE")}>
                        {t("Unfreeze")}
                      </Button>
                    )}
                    <Button variant="secondary" size="sm" onClick={() => setLimitsOpen(true)}>
                      <Settings2 className="h-3.5 w-3.5" /> {t("Limits")}
                    </Button>
                    <Button variant="danger" size="sm" loading={busy} onClick={() => cardAction("BLOCK")}>
                      <Lock className="h-3.5 w-3.5" /> {t("Block")}
                    </Button>
                  </div>
                </div>

                <Card>
                  <CardHeader title={t("Card settings")} subtitle={t("Changes apply immediately")} />
                  <div className="mt-3 space-y-3 px-5 pb-5">
                    <Switch
                      checked={selected?.onlinePayments ?? false}
                      onCheckedChange={(v) => togglePermission("onlinePayments", v)}
                      label={t("Online payments")}
                    />
                    <Switch
                      checked={selected?.internationalPayments ?? false}
                      onCheckedChange={(v) => togglePermission("internationalPayments", v)}
                      label={t("International payments")}
                    />
                    <Switch
                      checked={selected?.contactless ?? false}
                      onCheckedChange={(v) => togglePermission("contactless", v)}
                      label={t("Contactless (tap to pay)")}
                    />
                    <div className="grid grid-cols-2 gap-2 pt-2">
                      <div className="rounded-xl border border-white/8 bg-ink/40 px-3 py-2">
                        <p className="text-[9px] uppercase tracking-wider text-white/85">{t("Daily limit")}</p>
                        <p className="text-xs font-semibold text-white">{formatPKR(selected?.dailyLimitMinor ?? 0)}</p>
                      </div>
                      <div className="rounded-xl border border-white/8 bg-ink/40 px-3 py-2">
                        <p className="text-[9px] uppercase tracking-wider text-white/85">{t("Monthly limit")}</p>
                        <p className="text-xs font-semibold text-white">{formatPKR(selected?.monthlyLimitMinor ?? 0)}</p>
                      </div>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      className="w-full"
                      loading={busy}
                      onClick={() => cardAction("REPLACE")}
                    >
                      <RefreshCw className="h-3.5 w-3.5" /> {t("Replace this card")}
                    </Button>
                  </div>
                </Card>
              </div>

              <div className="space-y-4">
                <Card>
                  <CardHeader title={t("Your cards")} subtitle={t("Select a card to manage it")} />
                  <div className="mt-3 space-y-2 px-4 pb-4">
                    {cards.map((c) => (
                      <button
                        key={c.id}
                        onClick={() => {
                          setSelectedId(c.id);
                          setFlipped(false);
                        }}
                        className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition ${
                          selected?.id === c.id
                            ? "border-emerald/35 bg-emerald/8"
                            : "border-white/8 hover:border-white/20"
                        }`}
                      >
                        <span className="flex h-8 w-11 items-center justify-center rounded-md bg-gradient-to-br from-ink to-[#24352c] text-[9px] font-bold text-mint">
                          {c.network === "MASTERCARD" ? "MC" : "VISA"}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-white">
                            {c.tier} · {c.maskedNumber.slice(-4)}
                          </p>
                          <p className="text-[10px] text-white/85">
                            {t(c.cardType)} · {t("exp")} {String(c.expiryMonth).padStart(2, "0")}/{String(c.expiryYear).slice(-2)}
                          </p>
                        </div>
                        <Badge tone={statusTone(c.status)}>{c.status}</Badge>
                      </button>
                    ))}
                  </div>
                </Card>

                <Card>
                  <CardHeader title={t("Card transactions")} subtitle={t("Merchant activity for this card")} />
                  <div className="mt-3 divide-y divide-white/5">
                    {!selected?.transactions.length && (
                      <p className="px-5 py-8 text-center text-xs text-white/85">{t("No card transactions yet.")}</p>
                    )}
                    {selected?.transactions.map((tx) => (
                      <div key={tx.id} className="flex items-center gap-3 px-5 py-2.5">
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/8 bg-white/5 text-white/89">
                          <Store className="h-3.5 w-3.5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[12px] text-white">{tx.merchant}</p>
                          <p className="text-[10px] text-white/84">{formatDateTime(tx.createdAt)}</p>
                        </div>
                        <p className="text-[12px] font-medium text-white">{formatPKR(tx.amountMinor)}</p>
                      </div>
                    ))}
                  </div>
                </Card>
              </div>
            </div>
          )}
        </TabsContent>

        <TabsContent value="applications" className="mt-4">
          {!data?.applications.length ? (
            <Card>
              <EmptyState
                icon={<CreditCard className="h-5 w-5" />}
                title={t("No applications yet")}
                description={t("Apply for a virtual or physical card to see the review timeline.")}
                action={<Button size="sm" onClick={() => setApplyOpen(true)}>{t("Start an application")}</Button>}
              />
            </Card>
          ) : (
            <div className="space-y-3">
              {data.applications.map((a) => {
                const stageIndex = APP_STAGES.indexOf(a.status);
                return (
                  <Card key={a.id} className="p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-white">
                          {t(a.tier)} {t(a.cardType)} {t("card")}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-white/86">{a.reference}</p>
                      </div>
                      <Badge tone={statusTone(a.status)}>{t(a.status)}</Badge>
                    </div>

                    <div className="mt-4 grid gap-3 text-[11px] text-white/88 sm:grid-cols-3">
                      <div>
                        <p className="text-white/84">{t("Delivery")}</p>
                        <p className="mt-0.5 text-white/94">
                          {a.deliveryAddress}, {a.city} {a.postalCode}
                        </p>
                      </div>
                      <div>
                        <p className="text-white/84">{t("Contact")}</p>
                        <p className="mt-0.5 text-white/94">{a.contactNumber}</p>
                      </div>
                      <div>
                        <p className="text-white/84">{t("Submitted")}</p>
                        <p className="mt-0.5 text-white/94">{formatDateTime(a.createdAt)}</p>
                      </div>
                    </div>

                    {a.status === "REJECTED" ? (
                      <p className="mt-4 rounded-lg border border-red-500/20 bg-red-500/8 px-3 py-2 text-[11px] text-red-300">
                        {t("Rejected")}: {a.reviewNote ?? t("Please contact support.")}
                      </p>
                    ) : (
                      <div className="mt-4 flex items-center gap-1 overflow-x-auto no-scrollbar">
                        {APP_STAGES.map((stage, i) => (
                          <div key={stage} className="flex flex-1 items-center gap-1">
                            <div
                              className={`flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-1 text-[10px] ${
                                i <= stageIndex
                                  ? "border-emerald/30 bg-emerald/10 text-mint"
                                  : "border-white/8 text-white/84"
                              }`}
                            >
                              {t(stage)}
                            </div>
                            {i < APP_STAGES.length - 1 && (
                              <span className={`h-px flex-1 ${i < stageIndex ? "bg-emerald/40" : "bg-white/10"}`} />
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {a.reviewNote && a.status !== "REJECTED" && (
                      <p className="mt-3 text-[11px] text-white/88">{t("Review note")}: {a.reviewNote}</p>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Apply dialog */}
      <Dialog open={applyOpen} onOpenChange={setApplyOpen}>
        <DialogContent
          title={t("Apply for a debit card")}
          description={t("Your application is reviewed before a card is issued.")}
        >
          <form onSubmit={submitApplication} className="space-y-3.5">
            <Field label={t("Full name")} htmlFor="cardFullName">
              <Input
                id="cardFullName"
                required
                minLength={3}
                value={applyForm.fullName}
                onChange={(e) => setApplyForm({ ...applyForm, fullName: e.target.value })}
                placeholder={t("Enter your full name")}
              />
            </Field>
            <Field label={t("Delivery address")} htmlFor="cardAddress">
              <Input
                id="cardAddress"
                required
                value={applyForm.deliveryAddress}
                onChange={(e) => setApplyForm({ ...applyForm, deliveryAddress: e.target.value })}
                placeholder={t("Enter the delivery address")}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("City")} htmlFor="cardCity">
                <Input
                  id="cardCity"
                  required
                  value={applyForm.city}
                  onChange={(e) => setApplyForm({ ...applyForm, city: e.target.value })}
                  placeholder={t("Enter your city")}
                />
              </Field>
              <Field label={t("Postal code")} htmlFor="cardPostal">
                <Input
                  id="cardPostal"
                  required
                  value={applyForm.postalCode}
                  onChange={(e) => setApplyForm({ ...applyForm, postalCode: e.target.value })}
                  placeholder={t("Enter the postal code")}
                />
              </Field>
            </div>
            <Field label={t("Contact number")} htmlFor="cardContact">
              <Input
                id="cardContact"
                required
                value={applyForm.contactNumber}
                onChange={(e) => setApplyForm({ ...applyForm, contactNumber: e.target.value })}
                placeholder={t("Enter your contact number")}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("Card type")} htmlFor="cardType">
                <Select
                  id="cardType"
                  value={applyForm.cardType}
                  onChange={(e) => setApplyForm({ ...applyForm, cardType: e.target.value })}
                >
                  <option value="VIRTUAL">{t("Virtual (instant)")}</option>
                  <option value="PHYSICAL">{t("Physical (delivery)")}</option>
                </Select>
              </Field>
              <Field label={t("Tier")} htmlFor="tier">
                <Select
                  id="tier"
                  value={applyForm.tier}
                  onChange={(e) => setApplyForm({ ...applyForm, tier: e.target.value })}
                >
                  {Object.entries(data?.tiers ?? {}).map(([key, tier]) => (
                    <option key={key} value={key}>
                      {t(tier.label)}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="rounded-xl border border-white/8 bg-ink/40 px-3 py-2.5 text-[11px] text-white/88">
              {t("Tier limits")}: {t("daily")} {formatPKR(toMinor(Number(data?.tiers[applyForm.tier]?.dailyLimit ?? 100000)))} · {t("monthly")}{" "}
              {formatPKR(toMinor(Number(data?.tiers[applyForm.tier]?.monthlyLimit ?? 2000000)))}
            </div>
            <div className="flex gap-2 pt-1">
              <Button type="button" variant="secondary" onClick={() => setApplyOpen(false)}>
                {t("Cancel")}
              </Button>
              <Button type="submit" className="flex-1" loading={busy}>
                {t("Submit application")}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Limits dialog */}
      <Dialog open={limitsOpen} onOpenChange={setLimitsOpen}>
        <DialogContent title={t("Manage card limits")} description={t("Limits are daily and monthly spending caps in PKR.")}>
          <div className="space-y-3.5">
            <Field label={t("Daily limit (PKR)")} htmlFor="dailyLimit">
              <Input
                id="dailyLimit"
                value={dailyLimit}
                onChange={(e) => setDailyLimit(e.target.value.replace(/[^\d]/g, ""))}
                inputMode="numeric"
              />
            </Field>
            <Field label={t("Monthly limit (PKR)")} htmlFor="monthlyLimit">
              <Input
                id="monthlyLimit"
                value={monthlyLimit}
                onChange={(e) => setMonthlyLimit(e.target.value.replace(/[^\d]/g, ""))}
                inputMode="numeric"
              />
            </Field>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setLimitsOpen(false)}>
                {t("Cancel")}
              </Button>
              <Button className="flex-1" loading={busy} onClick={saveLimits}>
                {t("Save limits")}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <div className="grid gap-2 text-[11px] text-white/84 sm:grid-cols-3">
        <p className="flex items-center gap-1.5">
          <Wifi className="h-3.5 w-3.5" /> {t("Contactless can be turned off at any time")}
        </p>
        <p className="flex items-center gap-1.5">
          <Globe2 className="h-3.5 w-3.5" /> {t("International payments are off by default")}
        </p>
        <p className="flex items-center gap-1.5">
          <Eye className="h-3.5 w-3.5" /> {t("Card data stays masked in every view")}
        </p>
      </div>
    </div>
  );
}
