"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock3,
  Copy,
  Landmark,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Smartphone,
  Star,
  Wallet,
} from "lucide-react";
import { BankLogo } from "@/components/banking/bank-logo";
import { useI18n } from "@/components/i18n/language-provider";
import { toast } from "sonner";
import { PageHeader } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import {
  Badge,
  Card,
  CardHeader,
  EmptyState,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/primitives";
import { api, ApiError, newIdempotencyKey } from "@/lib/api-client";
import { useApi } from "@/lib/use-api";
import { formatPKR, formatDateTime } from "@/lib/utils";

type Bank = { code: string; name: string; short: string; kind: "BANK" | "WALLET"; mode: string; color: string };
type Beneficiary = {
  id: string;
  displayName: string;
  accountTitle: string;
  accountNumber: string;
  iban: string | null;
  bankCode: string;
  bankName: string;
  kind: string;
  isFavorite: boolean;
};
type Receipt = {
  reference: string;
  status: string;
  amountMinor: string;
  feeMinor: string;
  channel: string;
  counterparty: string | null;
  bankName: string | null;
  createdAt: string;
};

const PURPOSES = ["Family support", "Salary payment", "Rent", "Utility payment", "Education fee", "Business payment", "Own account"];
const OTTO_THRESHOLD = 5_000_000; // PKR 50,000 in minor units

function TransferForm() {
  const { t } = useI18n();
  const params = useSearchParams();
  const initialMode = params.get("mode");

  const [tab, setTab] = useState<"send" | "fund">(initialMode === "add" || initialMode === "withdraw" ? "fund" : "send");
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [bankSearch, setBankSearch] = useState("");
  const [selectedBank, setSelectedBank] = useState<Bank | null>(null);
  const [accountNumber, setAccountNumber] = useState("");
  const [accountTitle, setAccountTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [purpose, setPurpose] = useState(PURPOSES[0]);
  const [saveBeneficiary, setSaveBeneficiary] = useState(true);
  const [pin, setPin] = useState("");
  const [otp, setOtp] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState(newIdempotencyKey("trx"));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);

  // Funding tab state
  const [fundAction, setFundAction] = useState<"ADD" | "WITHDRAW">(initialMode === "withdraw" ? "WITHDRAW" : "ADD");
  const [fundAmount, setFundAmount] = useState("");
  const [fundPin, setFundPin] = useState("");
  const [fundBusy, setFundBusy] = useState(false);
  const [fundReceipt, setFundReceipt] = useState<{ reference: string; status: string } | null>(null);
  const depositResult = params.get("deposit");

  const { data: bankData, loading: banksLoading } = useApi<{ banks: Bank[] }>("/api/banks");
  const { data: dash } = useApi<{ wallet: { accountNumber: string; iban: string } | null }>("/api/dashboard");
  const { data: benData, reload: reloadBeneficiaries } = useApi<{ beneficiaries: Beneficiary[] }>("/api/beneficiaries");
  const { data: transferData } = useApi<{
    transfers: Array<
      Receipt & {
        description: string;
        counterpartyName: string | null;
        counterpartyBank: string | null;
      }
    >;
    limits: { bankFeeMinor: string; otpThresholdMinor: string };
    usage: Array<{
      channel: string;
      label: string;
      remaining: { daily: string; weekly: string; monthly: string };
    }>;
  }>("/api/transfers");

  const banks = useMemo(() => {
    const list = bankData?.banks ?? [];
    const q = bankSearch.trim().toLowerCase();
    return q
      ? list.filter(
          (b) =>
            b.name.toLowerCase().includes(q) ||
            b.short.toLowerCase().includes(q) ||
            b.code.toLowerCase().includes(q)
        )
      : list;
  }, [bankData, bankSearch]);

  const feeMinor = selectedBank ? (selectedBank.kind === "BANK" ? 2500n : 0n) : 0n;
  const amountMinor = useMemo(() => {
    const value = Number(amount.replace(/,/g, "")) || 0;
    return BigInt(Math.round(value * 100));
  }, [amount]);
  const needsOtp = amountMinor >= BigInt(OTTO_THRESHOLD);

  useEffect(() => {
    if (initialMode === "add" || initialMode === "withdraw") {
      setTab("fund");
      setFundAction(initialMode === "withdraw" ? "WITHDRAW" : "ADD");
    }
  }, [initialMode]);

  function resetTransfer() {
    setStep(1);
    setSelectedBank(null);
    setAccountNumber("");
    setAccountTitle("");
    setAmount("");
    setPin("");
    setOtp("");
    setError(null);
    setReceipt(null);
    setIdempotencyKey(newIdempotencyKey("trx"));
  }

  function pickBeneficiary(b: Beneficiary) {
    const bank = (bankData?.banks ?? []).find((x) => x.code === b.bankCode);
    setSelectedBank(bank ?? null);
    setAccountNumber(b.accountNumber);
    setAccountTitle(b.accountTitle);
    if (!bank) {
      setSelectedBank({
        code: b.bankCode,
        name: b.bankName,
        short: b.bankName,
        kind: b.kind === "WALLET" ? "WALLET" : "BANK",
        mode: "SIMULATED",
        color: "#00C878",
      });
    }
    setStep(2);
  }

  async function requestOtp() {
    try {
      const data = await api.post<{ devCode?: string }>("/api/auth/otp", { purpose: "TRANSFER" });
      if (data.devCode) setOtp(data.devCode);
      toast.info(t("One-time code sent"), { description: t("Use the code sent to your registered device.") });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Could not issue a code."));
    }
  }

  async function submitTransfer() {
    setBusy(true);
    setError(null);
    try {
      const result = await api.post<Receipt>("/api/transfers", {
        bankCode: selectedBank?.code,
        accountNumber,
        accountTitle,
        amount,
        purpose,
        pin,
        otp: needsOtp ? otp : undefined,
        saveBeneficiary,
        idempotencyKey,
      });
      setReceipt(result);
      setStep(4);
      reloadBeneficiaries(true);
      toast.success(result.status === "COMPLETED" ? t("Transfer completed") : t("Transfer submitted"), {
        description:
          result.status === "COMPLETED"
            ? `${t("Reference")} ${result.reference}`
            : `${t("Reference")} ${result.reference}. ${t("Awaiting bank confirmation.")}`,
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("Transfer failed."));
    } finally {
      setBusy(false);
    }
  }

  async function submitFund() {
    setFundBusy(true);
    try {
      if (fundAction === "ADD") {
        const result = await api.post<{ reference: string; status: string; checkoutUrl: string }>(
          "/api/wallet/deposits",
          { amount: fundAmount, idempotencyKey: newIdempotencyKey("dep") }
        );
        if (!result.checkoutUrl) throw new Error("The payment provider did not return a checkout link.");
        window.location.href = result.checkoutUrl;
        return;
      }
      const result = await api.post<{ reference: string; status: string }>("/api/wallet/fund", {
        amount: fundAmount,
        pin: fundPin,
        idempotencyKey: newIdempotencyKey("wd"),
      });
      setFundReceipt(result);
      setFundAmount("");
      setFundPin("");
      toast.success(t("Withdrawal completed"));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Request failed."));
    } finally {
      setFundBusy(false);
    }
  }

  function copy(text: string, label: string) {
    navigator.clipboard
      .writeText(text)
      .then(() => toast.success(`${label} ${t("copied")}`))
      .catch(() => toast.error(t("Could not copy")));
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("Money transfers")}
        subtitle={t("Wallet, bank and mobile wallet transfers with fees, PIN and one-time codes.")}
        action={<Badge tone="emerald">{t("Secured transfers")}</Badge>}
      />

      <Tabs value={tab} onValueChange={(v) => setTab(v as "send" | "fund")}>
        <TabsList className="max-w-sm">
          <TabsTrigger value="send">
            <span className="inline-flex items-center gap-1.5">
              <Send className="h-3.5 w-3.5" /> {t("Transfer")}
            </span>
          </TabsTrigger>
          <TabsTrigger value="fund">
            <span className="inline-flex items-center gap-1.5">
              <Wallet className="h-3.5 w-3.5" /> {t("Add / withdraw")}
            </span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="send" className="mt-4">
          {/* Stepper */}
          <div className="mb-4 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {["Recipient", "Details", "Confirm", "Receipt"].map((label, i) => {
              const n = (i + 1) as 1 | 2 | 3 | 4;
              const active = step === n;
              const done = step > n;
              return (
                <div key={label} className="flex items-center gap-1.5">
                  <div
                    className={`flex items-center gap-1.5 rounded-full border px-2 py-1.5 text-[10px] font-medium sm:px-3 sm:text-[11px] ${
                      active
                        ? "border-emerald/40 bg-emerald/12 text-mint"
                        : done
                          ? "border-emerald/20 bg-emerald/6 text-emerald/70"
                          : "border-white/10 text-white/85"
                    }`}
                  >
                    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-white/10 text-[9px]">
                      {done ? "✓" : n}
                    </span>
                    {t(label)}
                  </div>
                  {i < 3 && <span className="h-px w-2 bg-white/10 sm:w-6" />}
                </div>
              );
            })}
          </div>

          {step === 1 && (
            <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
              <Card>
                <CardHeader title={t("Choose a bank or wallet")} subtitle={t("19 banks · Easypaisa · JazzCash · RAQAMI wallet")} />
                <div className="px-5 pt-4">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/84" />
                    <Input
                      value={bankSearch}
                      onChange={(e) => setBankSearch(e.target.value)}
                      placeholder={t("Search HBL, Meezan, Easypaisa...")}
                      className="ps-9"
                      aria-label={t("Search banks")}
                    />
                  </div>
                </div>
                <div className="mt-3 max-h-[430px] space-y-1.5 overflow-y-auto px-4 pb-4">
                  {banksLoading && Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-14 rounded-xl" />)}
                  {!banksLoading && banks.length === 0 && (
                    <p className="py-10 text-center text-sm text-white/85">{t("No bank matches that search.")}</p>
                  )}
                  {banks.map((bank) => (
                    <button
                      key={bank.code}
                      onClick={() => {
                        setSelectedBank(bank);
                        setAccountNumber("");
                        setAccountTitle("");
                        setStep(2);
                      }}
                      className="flex w-full items-center gap-3 rounded-xl border border-white/8 bg-ink-2/40 px-3 py-2.5 text-left transition hover:border-emerald/30 hover:bg-ink-2"
                    >
                      <BankLogo code={bank.short} name={bank.name} color={bank.color} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-medium text-white">{bank.name}</p>
                        <p className="text-[10px] text-white/85">
                          {bank.kind === "WALLET" ? t("Mobile wallet") : t("Bank")} · {bank.code}
                        </p>
                      </div>
                      {bank.kind === "WALLET" ? (
                        <Smartphone className="h-4 w-4 text-white/80" />
                      ) : (
                        <Landmark className="h-4 w-4 text-white/80" />
                      )}
                    </button>
                  ))}
                </div>
              </Card>

              <div className="space-y-4">
                {transferData?.usage?.length ? (
                  <Card>
                    <CardHeader title={t("Your transfer limits")} subtitle={t("Checked on the server for every payment")} />
                    <div className="mt-3 divide-y divide-white/5">
                      {transferData.usage
                        .filter((u) => u.channel === "WALLET" || u.channel === "BANK")
                        .map((u) => (
                          <div key={u.channel} className="flex items-center justify-between gap-3 px-5 py-2.5">
                            <div className="min-w-0">
                              <p className="text-[12px] text-white/96">{u.label}</p>
                              <p className="text-[10px] text-white/85">{t("Left this week")} · PKR {(Number(u.remaining.weekly) / 100).toLocaleString("en-PK")}</p>
                            </div>
                            <div className="text-right">
                              <p className="text-[12px] font-medium text-mint">{formatPKR(u.remaining.daily)}</p>
                              <p className="text-[10px] text-white/85">{t("left today")}</p>
                            </div>
                          </div>
                        ))}
                    </div>
                  </Card>
                ) : null}
                <Card>
                  <CardHeader title={t("Saved beneficiaries")} subtitle={t("Tap to prefill the transfer")} />
                  <div className="mt-3 space-y-1.5 px-4 pb-4">
                    {!benData?.beneficiaries.length && (
                      <p className="py-6 text-center text-xs text-white/85">{t("No beneficiaries saved yet.")}</p>
                    )}
                    {benData?.beneficiaries.map((b) => (
                      <button
                        key={b.id}
                        onClick={() => pickBeneficiary(b)}
                        className="flex w-full items-center gap-2.5 rounded-xl border border-white/8 px-3 py-2 text-left transition hover:border-emerald/30"
                      >
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/6 text-[10px] font-semibold text-white/94">
                          {b.displayName.slice(0, 2).toUpperCase()}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium text-white">{b.displayName}</p>
                          <p className="truncate text-[10px] text-white/85">
                            {b.bankName} · {b.accountNumber}
                          </p>
                        </div>
                        {b.isFavorite && <Star className="h-3 w-3 fill-mint text-mint" />}
                      </button>
                    ))}
                  </div>
                </Card>

                <Card>
                  <CardHeader title={t("Recent transfers")} subtitle={t("Your last payments")} />
                  <div className="mt-3 divide-y divide-white/5">
                    {!transferData?.transfers.length && (
                      <p className="px-5 py-6 text-center text-xs text-white/85">{t("No transfers yet.")}</p>
                    )}
                    {transferData?.transfers.slice(0, 4).map((tx) => (
                      <div key={tx.reference} className="flex items-center justify-between gap-2 px-4 py-2.5">
                        <div className="min-w-0">
                          <p className="truncate text-[12px] text-white">
                            {tx.counterpartyName ?? tx.counterparty ?? t("Transfer")}
                          </p>
                          <p className="truncate text-[10px] text-white/84">
                            {tx.counterpartyBank ?? tx.bankName ?? "RAQAMI"} · {formatDateTime(tx.createdAt)}
                          </p>
                        </div>
                        <div className="text-end">
                          <p className="text-[12px] font-medium text-white">{formatPKR(tx.amountMinor)}</p>
                          <Badge tone={tx.status === "COMPLETED" ? "emerald" : "amber"}>{t(tx.status)}</Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>

                <div className="rounded-xl border border-emerald/20 bg-emerald/6 px-3.5 py-2.5 text-[11px] leading-relaxed text-soft/80">
                  {t("Bank transfers leave your wallet immediately. The final status is set when the partner bank confirms the payment.")}
                </div>
              </div>
            </div>
          )}

          {step === 2 && selectedBank && (
            <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
              <Card className="p-5">
                <div className="mb-4 flex items-center gap-3">
                  <BankLogo code={selectedBank.short} name={selectedBank.name} color={selectedBank.color} size="lg" />
                  <div>
                    <p className="text-sm font-semibold text-white">{selectedBank.name}</p>
                    <p className="text-[11px] text-white/86">
                      {selectedBank.kind === "WALLET" ? "Mobile wallet" : "Bank"} · {selectedBank.code}
                    </p>
                  </div>
                  <button onClick={() => setStep(1)} className="ml-auto text-[11px] text-mint hover:underline">
                    {t("Change")}
                  </button>
                </div>

                <div className="space-y-3.5">
                  <Field label={t("Account number / mobile number")} htmlFor="accountNumber">
                    <Input
                      id="accountNumber"
                      value={accountNumber}
                      onChange={(e) => setAccountNumber(e.target.value.replace(/[^\d\s-]/g, ""))}
                      placeholder={t("Enter the account or mobile number")}
                      inputMode="numeric"
                    />
                  </Field>
                  <Field label={t("IBAN (optional)")} htmlFor="iban">
                    <Input id="iban" placeholder={t("Enter the IBAN")} />
                  </Field>
                  <Field label={t("Account title")} htmlFor="accountTitle">
                    <Input
                      id="accountTitle"
                      value={accountTitle}
                      onChange={(e) => setAccountTitle(e.target.value)}
                      placeholder={t("Enter the account title")}
                    />
                  </Field>
                  <Field label={t("Amount (PKR)")} htmlFor="amount" hint={t("Minimum PKR 1.00 · maximum PKR 500,000.00")}>
                    <Input
                      id="amount"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
                      placeholder={t("Enter the amount")}
                      inputMode="decimal"
                    />
                  </Field>
                  <div className="flex flex-wrap gap-1.5">
                    {[1000, 5000, 25000, 50000].map((v) => (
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
                  <Field label={t("Purpose")} htmlFor="purpose">
                    <Select id="purpose" value={purpose} onChange={(e) => setPurpose(e.target.value)}>
                      {PURPOSES.map((p) => (
                        <option key={p} value={p}>
                          {t(p)}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <label className="flex items-center gap-2 text-xs text-white/90">
                    <input
                      type="checkbox"
                      checked={saveBeneficiary}
                      onChange={(e) => setSaveBeneficiary(e.target.checked)}
                      className="h-4 w-4 rounded border-white/20 bg-ink accent-emerald"
                    />
                    {t("Save this beneficiary for next time")}
                  </label>
                </div>

                <div className="mt-5 flex gap-2">
                  <Button variant="secondary" onClick={() => setStep(1)}>
                    <ArrowLeft className="h-4 w-4" /> {t("Back")}
                  </Button>
                  <Button
                    className="flex-1"
                    onClick={() => {
                      if (accountNumber.trim().length < 5 || accountTitle.trim().length < 3) {
                        toast.error(t("Enter the account number and account title."));
                        return;
                      }
                      if (amountMinor < 100n) {
                        toast.error(t("Enter an amount of at least PKR 1.00."));
                        return;
                      }
                      setIdempotencyKey(newIdempotencyKey("trx"));
                      setStep(3);
                    }}
                  >
                    {t("Review transfer")} <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </Card>

              <Card className="p-5">
                <p className="text-[13px] font-semibold text-white">{t("You are sending")}</p>
                <p className="mt-2 font-display text-3xl font-bold text-white">
                  {amountMinor > 0n ? formatPKR(amountMinor) : "PKR 0.00"}
                </p>
                <div className="mt-4 space-y-2 text-xs">
                  <Row label={t("To")} value={accountTitle || "—"} />
                  <Row label={t("Account")} value={accountNumber || "—"} />
                  <Row label={t("Bank")} value={selectedBank.name} />
                  <Row label={t("Purpose")} value={t(purpose)} />
                  <Row label={t("Transfer fee")} value={feeMinor === 0n ? t("Free") : formatPKR(feeMinor)} />
                  <div className="flex items-center justify-between border-t border-white/8 pt-2 text-sm">
                    <span className="text-white/90">{t("Total debit")}</span>
                    <span className="font-semibold text-white">{amountMinor > 0n ? formatPKR(amountMinor + feeMinor) : "—"}</span>
                  </div>
                </div>
                <div className="mt-4 flex items-start gap-2 rounded-xl border border-white/8 bg-ink/40 px-3 py-2.5 text-[11px] text-white/86">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint" />
                  {needsOtp
                    ? t("Transfers of PKR 50,000 or more need a one-time code and your PIN.")
                    : t("You will confirm with your 4 digit transaction PIN.")}
                </div>
              </Card>
            </div>
          )}

          {step === 3 && selectedBank && (
            <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
              <Card className="p-5">
                <p className="text-[13px] font-semibold text-white">{t("Confirm transfer")}</p>
                <p className="mt-1 text-[11px] text-white/86">
                  {t("Check every detail. A completed transfer cannot be reversed.")}
                </p>

                <div className="mt-4 space-y-2 rounded-xl border border-white/8 bg-ink/40 p-4 text-xs">
                  <Row label={t("Amount")} value={formatPKR(amountMinor)} />
                  <Row label={t("Fee")} value={feeMinor === 0n ? t("Free") : formatPKR(feeMinor)} />
                  <Row label={t("Total")} value={formatPKR(amountMinor + feeMinor)} />
                  <Row label={t("Beneficiary")} value={accountTitle} />
                  <Row label={t("Account")} value={accountNumber} />
                  <Row label={t("Bank")} value={`${selectedBank.name}${selectedBank.mode === "SIMULATED" ? ` (${t("simulated")})` : ""}`} />
                  <Row label={t("Purpose")} value={t(purpose)} />
                  <Row label={t("Reference")} value={t("Generated on completion")} />
                </div>

                {needsOtp && (
                  <div className="mt-4 rounded-xl border border-emerald/35 bg-emerald/15 p-3.5">
                    <p className="text-[11px] font-semibold text-white">
                      {t("One-time code required for {amount}", { amount: formatPKR(amountMinor) })}
                    </p>
                    <div className="mt-2 flex gap-2">
                      <Input
                        value={otp}
                        onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                        maxLength={6}
                        placeholder="000000"
                        className="max-w-[140px] text-center font-mono tracking-[0.3em]"
                        aria-label={t("One-time code")}
                      />
                      <Button variant="outline" size="sm" onClick={requestOtp} type="button">
                        {t("Send code")}
                      </Button>
                    </div>

                  </div>
                )}

                <div className="mt-4">
                  <Field label={t("Transaction PIN")} htmlFor="pin" hint={t("Enter the 4 digit PIN for your account.")}>
                    <Input
                      id="pin"
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={pin}
                      onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
                      placeholder="••••"
                      className="max-w-[160px] font-mono tracking-[0.5em]"
                    />
                  </Field>
                </div>

                {error && (
                  <p className="mt-3 rounded-lg border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                    {error}
                  </p>
                )}

                <div className="mt-5 flex gap-2">
                  <Button variant="secondary" onClick={() => setStep(2)}>
                    <ArrowLeft className="h-4 w-4" /> {t("Back")}
                  </Button>
                  <Button
                    className="flex-1"
                    loading={busy}
                    disabled={pin.length !== 4 || (needsOtp && otp.length !== 6)}
                    onClick={submitTransfer}
                  >
                    <Send className="h-4 w-4" /> {t("Send {amount}", { amount: formatPKR(amountMinor) })}
                  </Button>
                </div>
                <p className="mt-3 text-[10px] leading-relaxed text-white/80">
                  {t("Request idempotency key {key}… — a repeated submit cannot debit twice.", { key: idempotencyKey.slice(0, 18) })}
                </p>
              </Card>

              <Card className="p-5">
                <p className="text-[13px] font-semibold text-white">{t("Know your limits")}</p>
                <div className="mt-3 space-y-2 text-xs text-white/89">
                  <Row label={t("Per transfer")} value="PKR 1.00 – 500,000.00" />
                  <Row label={t("OTP required from")} value="PKR 50,000.00" />
                  <Row label={t("Bank transfer fee")} value={formatPKR(transferData?.limits.bankFeeMinor ?? "2500")} />
                  <Row label={t("Wallet transfer fee")} value={t("Free")} />
                </div>
                <div className="mt-4 space-y-2">
                  {["Money leaves your available balance", "A balanced journal entry is posted", "You get a reference and a receipt"].map(
                    (item) => (
                      <p key={item} className="flex items-start gap-2 text-[11px] text-white/88">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint" /> {t(item)}
                      </p>
                    )
                  )}
                </div>
              </Card>
            </div>
          )}

          {step === 4 && receipt && (
            <div className="mx-auto max-w-xl">
              <div className="print-receipt receipt-sheet overflow-hidden rounded-2xl border border-[#dbe5e0] shadow-xl">
                <div className="border-b border-[#e3ebe7] px-5 py-6 text-center sm:px-7">
                  <span
                    className={`mx-auto flex h-12 w-12 items-center justify-center rounded-full ${
                      "bg-emerald text-white"
                    }`}
                  >
                    {receipt.status === "COMPLETED" ? <CheckCircle2 className="h-6 w-6" /> : <Clock3 className="h-6 w-6" />}
                  </span>
                  <p className="mt-3 font-display text-xl font-bold text-black">
                    {receipt.status === "COMPLETED" ? t("Transfer completed") : t("Transfer submitted")}
                  </p>
                  <p className="mt-1 text-2xl font-bold text-black">{formatPKR(receipt.amountMinor)}</p>
                  <p className="mt-1 text-[11px] text-black/60">
                    {t("To")} {receipt.counterparty} · {receipt.bankName}
                  </p>
                  {receipt.status !== "COMPLETED" && (
                    <p className="mx-auto mt-3 max-w-sm rounded-lg bg-emerald px-3 py-2 text-[11px] text-white">
                      {t("The bank has not confirmed this payment yet. The status changes when the partner bank responds.")}
                    </p>
                  )}
                </div>
                <div className="space-y-2.5 px-5 py-5 text-xs sm:px-7">
                  <ReceiptRow label={t("Reference")} value={receipt.reference} />
                  <ReceiptRow label={t("Status")} value={t(receipt.status)} />
                  <ReceiptRow label={t("Fee")} value={formatPKR(receipt.feeMinor)} />
                  <ReceiptRow label={t("Channel")} value={t(receipt.channel.replace("_", " "))} />
                  <ReceiptRow label={t("Date")} value={formatDateTime(receipt.createdAt)} />
                  <ReceiptRow label={t("Mode")} value={receipt.bankName?.includes("RAQAMI") ? t("RAQAMI wallet") : t("Bank network")} />
                </div>
                <div className="flex flex-wrap gap-2 border-t border-[#e3ebe7] px-5 py-4 sm:px-7">
                  <Button
                    variant="secondary"
                    size="sm"
                    className="!border-[#d5e0da] !bg-[#f1f6f3] !text-black hover:!bg-[#e6efea]"
                    onClick={() => copy(receipt.reference, t("Reference"))}
                  >
                    <Copy className="h-3.5 w-3.5" /> {t("Copy reference")}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="!border-[#d5e0da] !text-black hover:!bg-[#f1f6f3]"
                    onClick={() => window.print()}
                  >
                    {t("Download / print")}
                  </Button>
                  <Button size="sm" className="ms-auto" onClick={resetTransfer}>
                    <Plus className="h-3.5 w-3.5" /> {t("New transfer")}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </TabsContent>

        <TabsContent value="fund" className="mt-4">
          <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
            <Card className="p-5">
              {depositResult && (
                <div
                  className={`mb-4 rounded-xl border px-3.5 py-2.5 text-[11px] ${
                    depositResult === "success"
                      ? "border-emerald/25 bg-emerald/6 text-soft/85"
                      : "border-emerald/35 bg-emerald/15 text-white"
                  }`}
                >
                  {depositResult === "success"
                    ? t("Payment returned. Your balance updates when the provider webhook confirms the deposit.")
                    : t("Payment was cancelled. No money moved and your balance did not change.")}
                </div>
              )}
              <div className="mb-4 flex gap-1.5 rounded-xl border border-white/8 bg-ink/40 p-1">
                {(["ADD", "WITHDRAW"] as const).map((action) => (
                  <button
                    key={action}
                    onClick={() => setFundAction(action)}
                    className={`flex-1 rounded-lg px-3 py-2 text-xs font-medium transition ${
                      fundAction === action ? "bg-emerald/15 text-mint" : "text-white/88 hover:text-white"
                    }`}
                  >
                    {action === "ADD" ? t("Add money") : t("Withdraw money")}
                  </button>
                ))}
              </div>

              <div className="space-y-3.5">
                <Field label={t("Amount (PKR)")} htmlFor="fundAmount" hint={t("Maximum PKR 500,000.00 per request")}>
                  <Input
                    id="fundAmount"
                    value={fundAmount}
                    onChange={(e) => setFundAmount(e.target.value.replace(/[^\d.]/g, ""))}
                    placeholder={t("Enter the amount")}
                    inputMode="decimal"
                  />
                </Field>
                <div className="flex flex-wrap gap-1.5">
                  {[1000, 5000, 10000, 25000].map((v) => (
                    <button
                      key={v}
                      onClick={() => setFundAmount(String(v))}
                      className="rounded-full border border-white/10 px-2.5 py-1 text-[11px] text-white/90 hover:border-emerald/40 hover:text-mint"
                    >
                      PKR {v.toLocaleString("en-PK")}
                    </button>
                  ))}
                </div>
                {fundAction === "WITHDRAW" && (
                  <Field label={t("Transaction PIN")} htmlFor="fundPin">
                    <Input
                      id="fundPin"
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={fundPin}
                      onChange={(e) => setFundPin(e.target.value.replace(/\D/g, ""))}
                      placeholder={t("Enter your 4 digit PIN")}
                      className="max-w-[190px] font-mono tracking-[0.5em]"
                    />
                  </Field>
                )}
                <Button
                  loading={fundBusy}
                  disabled={!fundAmount || (fundAction === "WITHDRAW" && fundPin.length !== 4)}
                  onClick={submitFund}
                  className="w-full"
                >
                  {fundAction === "ADD" ? <Plus className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />}
                  {fundAction === "ADD" ? t("Continue to secure payment") : t("Withdraw")}
                </Button>
              </div>

              {fundReceipt && (
                <div className="mt-4 rounded-xl border border-emerald/25 bg-emerald/6 p-3.5 text-xs">
                  <p className="font-semibold text-mint">{t("Withdrawal recorded")}</p>
                  <p className="mt-1 break-all text-white/90">{t("Reference")} {fundReceipt.reference}</p>
                </div>
              )}
            </Card>

            <div className="space-y-4">
              <Card className="p-5">
                <p className="text-[13px] font-semibold text-white">{t("Receive money")}</p>
                <p className="mt-1 text-[11px] text-white/86">{t("Share these details to receive a RAQAMI wallet transfer.")}</p>
                <div className="mt-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <div className="min-w-0 flex-1 rounded-xl border border-white/8 bg-ink/40 px-3 py-2">
                      <p className="text-[9px] uppercase tracking-wider text-white/85">{t("Account number")}</p>
                      <p className="truncate font-mono text-xs text-white" id="receive-account">
                        {dash?.wallet?.accountNumber ?? "—"}
                      </p>
                    </div>
                    <Button
                      variant="secondary"
                      size="icon"
                      onClick={() => {
                        const el = document.getElementById("receive-account");
                        if (el?.textContent) copy(el.textContent, t("Account number"));
                      }}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  <div className="rounded-xl border border-white/8 bg-ink/40 px-3 py-2">
                    <p className="text-[9px] uppercase tracking-wider text-white/85">IBAN</p>
                    <p className="truncate font-mono text-xs text-white">{dash?.wallet?.iban ?? "—"}</p>
                  </div>
                </div>
              </Card>
              <div className="rounded-xl border border-white/8 bg-ink-2/50 px-3.5 py-2.5 text-[11px] leading-relaxed text-white/88">
                {t("Deposits use the connected card payment provider. Your balance changes only after the provider sends a signed confirmation. Withdrawals post to the ledger at once.")}
              </div>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default function TransferPage() {
  return (
    <Suspense fallback={<div className="skeleton h-96 rounded-2xl" />}>
      <TransferForm />
    </Suspense>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="shrink-0 text-white/86">{label}</span>
      <span className="min-w-0 break-words text-end font-medium text-white/98">{value}</span>
    </div>
  );
}

function ReceiptRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="shrink-0 text-black/55">{label}</span>
      <span className="min-w-0 break-words text-end font-semibold text-black">{value}</span>
    </div>
  );
}
