"use client";

import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Droplets, Flame, Fuel, Landmark, Phone, Search, Smartphone, Wifi, Zap } from "lucide-react";
import { toast } from "sonner";
import { useI18n } from "@/components/i18n/language-provider";
import { PageHeader } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import {
  Badge,
  Card,
  CardHeader,
  Dialog,
  DialogContent,
  EmptyState,
  Skeleton,
  Tabs,
  TabsList,
  TabsTrigger,
  statusTone,
} from "@/components/ui/primitives";
import { api, ApiError, newIdempotencyKey } from "@/lib/api-client";
import { useApi } from "@/lib/use-api";
import { formatDateTime, formatPKR, parseAmountToMinor } from "@/lib/utils";

type Provider = { code: string; name: string; category: string; mode: string; consumerLabel: string };
type Tx = {
  id: string;
  reference: string;
  description: string;
  amountMinor: string;
  status: string;
  createdAt: string;
  counterpartyName: string | null;
};

const categories = [
  { key: "ALL", label: "All" },
  { key: "ELECTRICITY", label: "Electricity" },
  { key: "GAS", label: "Gas" },
  { key: "WATER", label: "Water" },
  { key: "INTERNET", label: "Internet" },
  { key: "MOBILE", label: "Mobile" },
  { key: "GOVERNMENT", label: "Government" },
];

const categoryIcon: Record<string, React.ReactNode> = {
  ELECTRICITY: <Zap className="h-4 w-4" />,
  GAS: <Flame className="h-4 w-4" />,
  WATER: <Droplets className="h-4 w-4" />,
  INTERNET: <Wifi className="h-4 w-4" />,
  MOBILE: <Smartphone className="h-4 w-4" />,
  GOVERNMENT: <Landmark className="h-4 w-4" />,
};

function BillsForm() {
  const { t } = useI18n();
  const params = useSearchParams();
  const [tab, setTab] = useState(params.get("tab") === "topup" ? "MOBILE" : "ALL");
  const [search, setSearch] = useState("");
  const [active, setActive] = useState<Provider | null>(null);
  const [consumer, setConsumer] = useState("");
  const [amount, setAmount] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{ reference: string; provider: string } | null>(null);

  const { data, loading, reload } = useApi<{ providers: Provider[]; history: Tx[] }>("/api/bills");

  const providers = useMemo(() => {
    const list = data?.providers ?? [];
    return list.filter(
      (p) =>
        (tab === "ALL" || p.category === tab) &&
        (!search.trim() || p.name.toLowerCase().includes(search.trim().toLowerCase()))
    );
  }, [data, tab, search]);

  async function pay(e: React.FormEvent) {
    e.preventDefault();
    if (!active) return;
    setBusy(true);
    setError(null);
    try {
      const result = await api.post<{ reference: string; provider: string }>("/api/bills", {
        providerCode: active.code,
        consumerNumber: consumer,
        amount,
        pin,
        idempotencyKey: newIdempotencyKey("bill"),
      });
      setReceipt({ reference: result.reference, provider: result.provider });
      toast.success(t("Payment completed"), { description: `${active.name} · ${result.reference}` });
      await reload(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("Payment failed."));
    } finally {
      setBusy(false);
    }
  }

  function closeDialog() {
    setActive(null);
    setConsumer("");
    setAmount("");
    setPin("");
    setError(null);
    setReceipt(null);
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("Bills & mobile")}
        subtitle={t("Electricity, gas, water, internet and mobile top-ups through simulated providers.")}
      />

      <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <Card>
          <div className="p-4">
            <Tabs value={tab} onValueChange={setTab}>
              <TabsList className="mb-3">
                {categories.map((c) => (
                  <TabsTrigger key={c.key} value={c.key}>
                    {t(c.label)}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/84" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("Search a biller or mobile network")}
                className="ps-9"
                aria-label={t("Search billers")}
              />
            </div>
          </div>

          <div className="grid gap-2 px-4 pb-4 sm:grid-cols-2">
            {loading && Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-16 rounded-xl" />)}
            {!loading && providers.length === 0 && (
              <p className="col-span-full py-10 text-center text-sm text-white/85">{t("No provider matches that search.")}</p>
            )}
            {providers.map((p) => (
              <button
                key={p.code}
                onClick={() => setActive(p)}
                className="flex items-center gap-3 rounded-xl border border-white/8 bg-ink-2/40 px-3 py-3 text-left transition hover:border-emerald/30 hover:bg-ink-2"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-emerald/20 bg-emerald/10 text-mint">
                  {categoryIcon[p.category] ?? <Fuel className="h-4 w-4" />}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-medium text-white">{p.name}</p>
                  <p className="text-[10px] uppercase tracking-wide text-white/85">{t(p.category)}</p>
                </div>
                <Badge tone="amber" className="ml-auto text-[9px]">
                  {p.mode === "SANDBOX" ? t("Sandbox") : t("Simulated")}
                </Badge>
              </button>
            ))}
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title={t("Recent bill payments")} subtitle={t("Last 10 payments")} />
            <div className="mt-3 divide-y divide-white/5">
              {!data?.history.length && (
                <p className="px-5 py-8 text-center text-xs text-white/85">{t("No bill payments yet.")}</p>
              )}
              {data?.history.slice(0, 6).map((tx) => (
                <div key={tx.id} className="flex items-center justify-between gap-2 px-5 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-[12px] text-white">{tx.description}</p>
                    <p className="text-[10px] text-white/84">{formatDateTime(tx.createdAt)}</p>
                  </div>
                  <div className="text-end">
                    <p className="text-[12px] font-medium text-white">{formatPKR(tx.amountMinor)}</p>
                    <Badge tone={statusTone(tx.status)}>{t(tx.status)}</Badge>
                  </div>
                </div>
              ))}
            </div>
          </Card>
          <div className="rounded-xl border border-emerald/20 bg-emerald/6 px-3.5 py-2.5 text-[11px] leading-relaxed text-soft/80">
            {t("Bill payments post to the ledger at once. Biller confirmation may arrive later and is shown on the receipt.")}
          </div>
        </div>
      </div>

      <Dialog open={Boolean(active)} onOpenChange={(open) => !open && closeDialog()}>
        {active && (
          <DialogContent
            title={receipt ? t("Payment receipt") : t("Pay {provider}", { provider: active.name })}
            description={receipt ? t("Recorded on the RAQAMI ledger.") : t("Enter the bill details and confirm with your PIN.")}
          >
            {receipt ? (
              <div>
                <div className="print-receipt receipt-sheet rounded-2xl border border-[#dbe5e0] p-5 text-center">
                  <p className="text-xs uppercase tracking-wider text-black/55">{t("Payment completed")}</p>
                  <p className="mt-2 font-display text-2xl font-bold text-black">{formatPKR(parseAmountToMinor(amount))}</p>
                  <p className="mt-1 text-xs text-black/60">
                    {receipt.provider} · {t("consumer")} {consumer}
                  </p>
                  <p className="mt-3 break-all font-mono text-[11px] font-semibold text-black">{receipt.reference}</p>
                </div>
                <div className="mt-3 flex gap-2">
                  <Button variant="secondary" size="sm" onClick={() => window.print()}>
                    {t("Print")}
                  </Button>
                  <Button size="sm" className="ms-auto" onClick={closeDialog}>
                    {t("Done")}
                  </Button>
                </div>
              </div>
            ) : (
              <form onSubmit={pay} className="space-y-3.5">
                <Field label={t(active.consumerLabel)} htmlFor="consumer">
                  <Input
                    id="consumer"
                    required
                    value={consumer}
                    onChange={(e) => setConsumer(e.target.value)}
                    placeholder={t("Enter the number printed on your bill")}
                  />
                </Field>
                <Field label={t("Amount (PKR)")} htmlFor="billAmount">
                  <Input
                    id="billAmount"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
                    placeholder={t("Enter the bill amount")}
                    inputMode="decimal"
                  />
                </Field>
                <div className="flex flex-wrap gap-1.5">
                  {(active.category === "MOBILE" ? [100, 250, 500, 1000] : [500, 1000, 2500, 5000]).map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setAmount(String(v))}
                      className="rounded-full border border-white/10 px-2.5 py-1 text-[11px] text-white/90 hover:border-emerald/40 hover:text-mint"
                    >
                      PKR {v.toLocaleString("en-PK")}
                    </button>
                  ))}
                </div>
                <Field label={t("Transaction PIN")} htmlFor="billPin" hint={t("Enter the 4 digit PIN for your account.")}>
                  <Input
                    id="billPin"
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    required
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
                    placeholder="••••"
                    className="max-w-[160px] font-mono tracking-[0.5em]"
                  />
                </Field>
                {error && (
                  <p className="rounded-lg border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs text-red-300">{error}</p>
                )}
                <div className="flex gap-2">
                  <Button type="button" variant="secondary" onClick={closeDialog}>
                    {t("Cancel")}
                  </Button>
                  <Button type="submit" className="flex-1" loading={busy} disabled={pin.length !== 4}>
                    <Phone className="h-4 w-4" /> {t("Pay now")}
                  </Button>
                </div>
              </form>
            )}
          </DialogContent>
        )}
      </Dialog>

      {!loading && !data?.providers.length && (
        <EmptyState title={t("No billers available")} description={t("Billers could not be loaded. Try again in a moment.")} />
      )}
    </div>
  );
}

export default function BillsPage() {
  return (
    <Suspense fallback={<div className="skeleton h-96 rounded-2xl" />}>
      <BillsForm />
    </Suspense>
  );
}
