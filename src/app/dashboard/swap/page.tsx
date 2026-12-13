
"use client";

import { useMemo, useState } from "react";
import { ArrowDownUp, RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/primitives";
import { Input, Select } from "@/components/ui/field";
import { useApi } from "@/lib/use-api";

type Rate = {
  pair: string;
  base: string;
  quote: string;
  rate: number;
  updatedAt: string;
};

type RatesResponse = {
  base: string;
  rates: Rate[];
  source: string;
  demoData: boolean;
};

const currencyNames: Record<string, string> = {
  PKR: "Pakistani Rupee",
  USD: "US Dollar",
  GBP: "British Pound",
  EUR: "Euro",
  AED: "UAE Dirham",
  SAR: "Saudi Riyal",
};

export default function SwapPage() {
  const { data, loading, error, reload } =
    useApi<RatesResponse>("/api/rates");

  const [amount, setAmount] = useState("100");
  const [from, setFrom] = useState("USD");
  const [to, setTo] = useState("PKR");

  const currencies = useMemo(() => {
    const values = new Set<string>(["PKR"]);
    data?.rates?.forEach((rate) => {
      values.add(rate.base);
      values.add(rate.quote);
    });
    return Array.from(values);
  }, [data]);

  const rateMap = useMemo(() => {
    const map = new Map<string, number>();

    data?.rates?.forEach((rate) => {
      map.set(`${rate.base}/${rate.quote}`, rate.rate);
    });

    return map;
  }, [data]);

  const numericAmount = Number(amount);

  const conversionRate = useMemo(() => {
    if (from === to) return 1;

    const direct = rateMap.get(`${from}/${to}`);
    if (direct) return direct;

    const reverse = rateMap.get(`${to}/${from}`);
    if (reverse) return 1 / reverse;

    const fromToPKR =
      from === "PKR" ? 1 : rateMap.get(`${from}/PKR`);

    const pkrToTarget =
      to === "PKR" ? 1 : rateMap.get(`${to}/PKR`);

    if (fromToPKR && pkrToTarget) {
      return fromToPKR / pkrToTarget;
    }

    return null;
  }, [from, to, rateMap]);

  const converted =
    conversionRate !== null &&
    Number.isFinite(numericAmount) &&
    numericAmount > 0
      ? numericAmount * conversionRate
      : null;

  const formatMoney = (value: number, currency: string) =>
    new Intl.NumberFormat("en", {
      style: "currency",
      currency,
      maximumFractionDigits: currency === "PKR" ? 2 : 4,
    }).format(value);

  const latestUpdate = data?.rates?.length
    ? data.rates.reduce(
        (latest, item) =>
          new Date(item.updatedAt) > new Date(latest)
            ? item.updatedAt
            : latest,
        data.rates[0].updatedAt,
      )
    : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Currency Swap"
        subtitle="Convert currencies using the latest available indicative rates."
      />

      <div className="mx-auto max-w-2xl space-y-5">
        <Card>
          <CardHeader
            title="Currency converter"
            subtitle="Check the estimated value of your currency."
          />

          <div className="space-y-5 p-5">
            {error && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
                Unable to load exchange rates. Please try again.
              </div>
            )}

            <div className="space-y-2">
              <label className="text-sm text-white/70">
                You send
              </label>

              <div className="grid grid-cols-[1fr_130px] gap-3">
                <Input
                  type="number"
                  min="0"
                  step="any"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  placeholder="Enter amount"
                />

                <Select
                  value={from}
                  onChange={(event) => setFrom(event.target.value)}
                >
                  {currencies.map((currency) => (
                    <option key={currency} value={currency}>
                      {currency}
                    </option>
                  ))}
                </Select>
              </div>

              <p className="text-xs text-white/40">
                {currencyNames[from] ?? from}
              </p>
            </div>

            <div className="flex justify-center">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setFrom(to);
                  setTo(from);
                }}
                aria-label="Swap currencies"
              >
                <ArrowDownUp className="h-4 w-4" />
              </Button>
            </div>

            <div className="space-y-2">
              <label className="text-sm text-white/70">
                You receive
              </label>

              <div className="grid grid-cols-[1fr_130px] gap-3">
                <div className="flex min-h-11 items-center rounded-xl border border-white/10 bg-white/5 px-3 text-lg font-semibold text-white">
                  {loading
                    ? "Loading..."
                    : converted !== null
                      ? formatMoney(converted, to)
                      : "—"}
                </div>

                <Select
                  value={to}
                  onChange={(event) => setTo(event.target.value)}
                >
                  {currencies.map((currency) => (
                    <option key={currency} value={currency}>
                      {currency}
                    </option>
                  ))}
                </Select>
              </div>

              <p className="text-xs text-white/40">
                {currencyNames[to] ?? to}
              </p>
            </div>

            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4">
              <p className="text-sm font-medium text-emerald-300">
                Indicative exchange rate
              </p>

              <p className="mt-1 text-white">
                {conversionRate !== null
                  ? `1 ${from} = ${conversionRate.toFixed(6)} ${to}`
                  : "Rate unavailable for this currency pair"}
              </p>
            </div>

            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-white/40">
                {latestUpdate
                  ? `Updated: ${new Date(latestUpdate).toLocaleString()}`
                  : "Exchange rates unavailable"}
              </p>

              <Button
                type="button"
                variant="outline"
                onClick={() => reload()}
                disabled={loading}
              >
                <RefreshCw className="mr-2 h-4 w-4" />
                Refresh
              </Button>
            </div>
          </div>
        </Card>

        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-sm text-white/80">
          This is an indicative currency converter only. No money will be
          transferred, exchanged, or deducted from your RAQAMI wallet.
        </div>
      </div>
    </div>
  );
}
