
"use client";

import { useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import {
  Camera,
  CheckCircle2,
  Copy,
  Loader2,
  QrCode,
  Send,
  Store,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader, StatCard } from "@/components/dashboard/widgets";
import { Badge, Card, CardHeader, EmptyState, statusTone } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { useApi } from "@/lib/use-api";
import { api, ApiError, newIdempotencyKey } from "@/lib/api-client";
import { useI18n } from "@/components/i18n/language-provider";
import { formatDateTime, formatPKR } from "@/lib/utils";

type QrData = {
  accountNumber: string;
  payload: string;
  merchant: {
    id: string;
    businessName: string;
    status: string;
    qrCode: string;
    payload: string;
  } | null;
  requests: Array<{
    id: string;
    code: string;
    amountMinor: string | null;
    note: string | null;
    expiresAt: string;
  }>;
  payments: Array<{
    id: string;
    reference: string;
    amountMinor: string;
    status: string;
    note: string | null;
    createdAt: string;
    direction: string;
  }>;
};

type MerchantData = {
  merchant: {
    id: string;
    businessName: string;
    status: string;
    qrCode: string;
    payload: string;
  } | null;
  sales: {
    todayMinor: string;
    monthMinor: string;
    count: number;
    payments: Array<{
      id: string;
      reference: string;
      amountMinor: string;
      status: string;
      createdAt: string;
    }>;
  } | null;
};

type Receipt = {
  reference: string;
  status: string;
  amountMinor: string;
  counterparty: string | null;
  createdAt: string;
};

const tabs = ["my", "scan", "request", "merchant"] as const;
type Tab = (typeof tabs)[number];

export default function QrPage() {
  const { t } = useI18n();
  const { data, loading, reload } = useApi<QrData>("/api/qr");
  const merchantApi = useApi<MerchantData>("/api/qr/merchant");

  const [tab, setTab] = useState<Tab>("my");
  const [code, setCode] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  const scannerRef = useRef<Html5Qrcode | null>(null);

  const [requestAmount, setRequestAmount] = useState("");
  const [requestNote, setRequestNote] = useState("");
  const [merchantForm, setMerchantForm] = useState({
    businessName: "",
    category: "RETAIL",
    city: "Karachi",
    address: "",
    phone: "",
  });
  const [merchantBusy, setMerchantBusy] = useState(false);

  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("tab") === "merchant"
    ) {
      setTab("merchant");
    }
  }, []);

  useEffect(() => {
    return () => {
      const scanner = scannerRef.current;

      if (scanner?.isScanning) {
        void scanner
          .stop()
          .then(() => scanner.clear())
          .catch(() => {});
      } else if (scanner) {
        try {
          scanner.clear();
        } catch {
          // Scanner already cleared.
        }
      }

      scannerRef.current = null;
    };
  }, []);

  async function stopScan() {
    const scanner = scannerRef.current;

    try {
      if (scanner?.isScanning) {
        await scanner.stop();
      }

      scanner?.clear();
    } catch {
      // Camera may already be stopped.
    }

    scannerRef.current = null;
    setScanning(false);
  }

  async function startScan() {
    setScanError(null);

    if (!navigator.mediaDevices?.getUserMedia) {
      setScanError(
        t("Camera permission was not granted. You can still enter the code manually.")
      );
      return;
    }

    try {
      if (scannerRef.current) {
        await stopScan();
      }

      const scanner = new Html5Qrcode("qr-reader");
      scannerRef.current = scanner;

      await scanner.start(
        { facingMode: "environment" },
        {
          fps: 10,
          qrbox: { width: 250, height: 250 },
          aspectRatio: 1,
        },
        async (decodedText) => {
          setCode(decodedText);
          setTab("scan");
          await stopScan();
          toast.success(t("QR code read"));
        },
        () => {
          // Keep scanning until a QR code is detected.
        }
      );

      setScanning(true);
    } catch {
      const scanner = scannerRef.current;

      try {
        if (scanner?.isScanning) {
          await scanner.stop();
        }
        scanner?.clear();
      } catch {
        // Ignore cleanup errors.
      }

      scannerRef.current = null;
      setScanning(false);
      setScanError(
        t("Camera permission was not granted. You can still enter the code manually.")
      );
    }
  }

  async function pay() {
    if (!code.trim()) {
      return toast.error(t("Scan or enter a QR code."));
    }

    if (!pin.trim()) {
      return toast.error(t("Enter your transaction PIN."));
    }

    setBusy(true);

    try {
      const result = await api.post<Receipt>("/api/qr/pay", {
        code: code.trim(),
        amount: amount || undefined,
        note: note || undefined,
        pin,
        idempotencyKey: newIdempotencyKey("qr"),
      });

      setReceipt({
        ...result,
        counterparty: result.counterparty ?? null,
      });

      setPin("");
      setAmount("");
      setNote("");

      toast.success(t("QR payment complete"));
      reload(true);
      merchantApi.reload(true);
    } catch (error) {
      toast.error(
        error instanceof ApiError ? error.message : t("Payment failed.")
      );
    } finally {
      setBusy(false);
    }
  }

  async function createRequest() {
    if (!requestAmount) {
      return toast.error(t("Enter an amount."));
    }

    setBusy(true);

    try {
      await api.post("/api/qr", {
        amount: requestAmount,
        note: requestNote || undefined,
      });

      toast.success(t("Payment request created"));
      setRequestAmount("");
      setRequestNote("");
      reload(true);
    } catch (error) {
      toast.error(
        error instanceof ApiError
          ? error.message
          : t("Could not create the request.")
      );
    } finally {
      setBusy(false);
    }
  }

  async function saveMerchant() {
    setMerchantBusy(true);

    try {
      await api.post("/api/qr/merchant", merchantForm);

      toast.success(t("Merchant profile saved"));
      merchantApi.reload(true);
      reload(true);
    } catch (error) {
      toast.error(
        error instanceof ApiError
          ? error.message
          : t("Could not save the merchant profile.")
      );
    } finally {
      setMerchantBusy(false);
    }
  }

  function copy(value: string) {
    navigator.clipboard
      .writeText(value)
      .then(() => toast.success(t("Copied")))
      .catch(() => toast.error(t("Could not copy")));
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("qr.title")}
        subtitle={t("qr.subtitle")}
        action={
          <Button
            variant="outline"
            size="sm"
            onClick={() => setTab("scan")}
          >
            <Camera className="h-3.5 w-3.5" />
            {t("qr.scan")}
          </Button>
        }
      />

      <div className="flex gap-1 overflow-x-auto rounded-xl border border-white/8 bg-ink-2/60 p-1 no-scrollbar">
        {tabs.map((item) => (
          <button
            key={item}
            onClick={() => setTab(item)}
            className={`flex-1 whitespace-nowrap rounded-lg px-3 py-2 text-[12px] font-medium transition ${
              tab === item
                ? "bg-emerald/15 text-mint"
                : "text-white/90 hover:bg-white/5"
            }`}
          >
            {item === "my"
              ? t("qr.myCode")
              : item === "scan"
                ? t("qr.scan")
                : item === "request"
                  ? t("qr.request")
                  : t("qr.merchant")}
          </button>
        ))}
      </div>

      {receipt && (
        <Card className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald/15 text-mint">
                <CheckCircle2 className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-semibold text-white">
                  {t("Payment complete")}
                </p>
                <p className="text-[11px] text-white/88">
                  {receipt.counterparty ?? t("QR payment")}
                </p>
              </div>
            </div>

            <button
              onClick={() => setReceipt(null)}
              className="rounded-lg p-1 text-white/86 hover:bg-white/10"
              aria-label={t("Close receipt")}
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 grid gap-2 rounded-xl border border-white/8 bg-ink/40 p-4 text-xs">
            <div className="flex justify-between">
              <span className="text-white/86">{t("Amount")}</span>
              <span className="font-semibold text-white">
                {formatPKR(receipt.amountMinor)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-white/86">{t("common.reference")}</span>
              <span className="font-mono text-white/96">
                {receipt.reference}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-white/86">{t("common.status")}</span>
              <Badge tone={statusTone(receipt.status)}>
                {t(receipt.status)}
              </Badge>
            </div>
            <div className="flex justify-between">
              <span className="text-white/86">{t("common.date")}</span>
              <span className="text-white/94">
                {formatDateTime(receipt.createdAt)}
              </span>
            </div>
          </div>

          <div className="mt-3 flex justify-end">
            <Button
              size="sm"
              variant="outline"
              onClick={() => window.print()}
            >
              {t("Print receipt")}
            </Button>
          </div>
        </Card>
      )}

      {tab === "my" && (
        <div className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
          <Card className="p-5">
            <CardHeader
              title={t("qr.myCode")}
              subtitle={t("Share this code to receive money into your RAQAMI wallet.")}
            />

            <div className="mt-4 flex flex-col items-center">
              {data?.payload ? (
                <img
                  src={`/api/qr/image?text=${encodeURIComponent(data.payload)}`}
                  alt={t("Your RAQAMI payment QR code")}
                  className="h-56 w-56 rounded-xl border border-white/10 bg-mist p-2"
                />
              ) : (
                <div className="skeleton h-56 w-56 rounded-xl" />
              )}

              <p className="mt-3 font-mono text-xs text-white/91">
                {data?.accountNumber ?? "—"}
              </p>

              <div className="mt-3 flex gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => data?.payload && copy(data.payload)}
                >
                  <Copy className="h-3.5 w-3.5" />
                  {t("Copy link")}
                </Button>

                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => data?.payload && copy(data.accountNumber)}
                >
                  {t("Copy account")}
                </Button>
              </div>
            </div>

            <div className="mt-5 rounded-xl border border-emerald/35 bg-emerald/15 px-3 py-2 text-[11px] text-white">
              {t("common.simulated")}:{" "}
              {t("payments move inside the RAQAMI ledger. No real card or Raast rail is used.")}
            </div>
          </Card>

          <Card>
            <CardHeader
              title={t("Recent QR payments")}
              subtitle={t("Sent and received")}
            />

            {loading && !data ? (
              <div className="space-y-2 p-5">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="skeleton h-12 rounded-lg" />
                ))}
              </div>
            ) : !data?.payments.length ? (
              <EmptyState
                icon={<QrCode className="h-5 w-5" />}
                title={t("No QR payments yet")}
                description={t("Scan a code or share yours to start.")}
              />
            ) : (
              <ul className="mt-3 divide-y divide-white/5">
                {data.payments.map((p) => (
                  <li
                    key={p.id}
                    className="flex items-center gap-3 px-5 py-3"
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-mint">
                      <QrCode className="h-4 w-4" />
                    </span>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12px] text-white">
                        {p.direction === "SENT"
                          ? t("Sent")
                          : t("Received")}{" "}
                        · {p.reference}
                      </p>
                      <p className="text-[10px] text-white/85">
                        {formatDateTime(p.createdAt)}
                      </p>
                    </div>

                    <div className="text-right">
                      <p
                        className={`text-[12px] font-semibold ${
                          p.direction === "RECEIVED"
                            ? "text-mint"
                            : "text-white"
                        }`}
                      >
                        {formatPKR(p.amountMinor)}
                      </p>
                      <Badge tone={statusTone(p.status)}>
                        {t(p.status)}
                      </Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      {tab === "scan" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-5">
            <CardHeader
              title={t("qr.scan")}
              subtitle={t("Use the camera or enter the code manually.")}
            />

            <div className="mt-4 overflow-hidden rounded-xl border border-white/10 bg-ink p-2">
              <div
                id="qr-reader"
                className="min-h-[300px] w-full overflow-hidden"
              />
            </div>

            {scanning ? (
              <Button
                className="mt-3 w-full"
                variant="secondary"
                onClick={stopScan}
              >
                {t("Stop camera")}
              </Button>
            ) : (
              <Button
                className="mt-3 w-full"
                onClick={startScan}
              >
                <Camera className="h-4 w-4" />
                {t("Open camera")}
              </Button>
            )}

            {scanError && (
              <p className="mt-2 text-[11px] text-white">
                {scanError}
              </p>
            )}

            <Field label={t("QR code or payload")} className="mt-4">
              <Textarea
                value={code}
                onChange={(e) => setCode(e.target.value)}
                rows={3}
                placeholder="raqami://pay?to=..."
              />
            </Field>
          </Card>

          <Card className="p-5">
            <CardHeader
              title={t("qr.pay")}
              subtitle={t("Check the receiver details before you confirm.")}
            />

            <div className="mt-4 space-y-3">
              <Field
                label={t("Amount (PKR)")}
                hint={t("Leave empty when the QR code already contains the amount.")}
              >
                <Input
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  inputMode="decimal"
                  placeholder="0.00"
                />
              </Field>

              <Field label={t("Note (optional)")}>
                <Input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={140}
                  placeholder={t("Lunch, invoice, rent")}
                />
              </Field>

              <Field label={t("common.pin")}>
                <Input
                  value={pin}
                  onChange={(e) =>
                    setPin(e.target.value.replace(/\D/g, "").slice(0, 4))
                  }
                  inputMode="numeric"
                  type="password"
                  maxLength={4}
                  placeholder="••••"
                />
              </Field>

              <Button
                className="w-full"
                onClick={pay}
                disabled={busy}
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                {t("qr.pay")}
              </Button>

              <p className="text-[11px] text-white/85">
                {t("The receiver sees the amount after the balanced ledger entry is posted. The fee is zero.")}
              </p>
            </div>
          </Card>
        </div>
      )}

      {tab === "request" && (
        <div className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
          <Card className="p-5">
            <CardHeader
              title={t("qr.request")}
              subtitle={t("Create a code that another RAQAMI customer can pay.")}
            />

            <div className="mt-4 space-y-3">
              <Field label={t("Amount (PKR)")}>
                <Input
                  value={requestAmount}
                  onChange={(e) => setRequestAmount(e.target.value)}
                  inputMode="decimal"
                  placeholder="500.00"
                />
              </Field>

              <Field label={t("Note (optional)")}>
                <Input
                  value={requestNote}
                  onChange={(e) => setRequestNote(e.target.value)}
                  maxLength={140}
                  placeholder={t("Dinner share")}
                />
              </Field>

              <Button
                className="w-full"
                onClick={createRequest}
                disabled={busy}
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <QrCode className="h-4 w-4" />
                )}
                {t("Create request")}
              </Button>
            </div>
          </Card>

          <Card>
            <CardHeader
              title={t("Open requests")}
              subtitle={t("Each code expires after 24 hours.")}
            />

            {!data?.requests.length ? (
              <EmptyState
                icon={<QrCode className="h-5 w-5" />}
                title={t("No open requests")}
                description={t("Create a request to receive money.")}
              />
            ) : (
              <div className="grid gap-3 p-4 sm:grid-cols-2">
                {data.requests.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-xl border border-white/8 bg-ink/40 p-3"
                  >
                    <img
                      src={`/api/qr/image?text=${encodeURIComponent(`raqami://pay?to=${r.code}`)}`}
                      alt={`QR request ${r.code}`}
                      className="mx-auto h-32 w-32 rounded-lg bg-mist p-1"
                    />
                    <p className="mt-2 text-center font-mono text-[10px] text-white/90">
                      {r.code}
                    </p>
                    <p className="text-center text-[12px] font-semibold text-white">
                      {r.amountMinor
                        ? formatPKR(r.amountMinor)
                        : t("Any amount")}
                    </p>
                    {r.note && (
                      <p className="text-center text-[10px] text-white/85">
                        {r.note}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === "merchant" && (
        <div className="space-y-4">
          {!merchantApi.data?.merchant ? (
            <Card className="p-5">
              <CardHeader
                title={t("Register as a merchant")}
                subtitle={t("Create a business QR code and accept RAQAMI payments.")}
              />

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <Field label={t("Business name")}>
                  <Input
                    value={merchantForm.businessName}
                    onChange={(e) =>
                      setMerchantForm({
                        ...merchantForm,
                        businessName: e.target.value,
                      })
                    }
                    placeholder={t("Sana Store")}
                  />
                </Field>

                <Field label={t("Category")}>
                  <select
                    value={merchantForm.category}
                    onChange={(e) =>
                      setMerchantForm({
                        ...merchantForm,
                        category: e.target.value,
                      })
                    }
                    className="h-11 w-full rounded-xl border border-white/10 bg-ink-2 px-3 text-sm text-white"
                  >
                    {[
                      "RETAIL",
                      "FOOD",
                      "SERVICES",
                      "HEALTH",
                      "EDUCATION",
                      "TRANSPORT",
                    ].map((c) => (
                      <option key={c} value={c}>
                        {t(c)}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label={t("City")}>
                  <Input
                    value={merchantForm.city}
                    onChange={(e) =>
                      setMerchantForm({
                        ...merchantForm,
                        city: e.target.value,
                      })
                    }
                  />
                </Field>

                <Field label={t("Phone")}>
                  <Input
                    value={merchantForm.phone}
                    onChange={(e) =>
                      setMerchantForm({
                        ...merchantForm,
                        phone: e.target.value,
                      })
                    }
                    placeholder="+92 300 0000000"
                  />
                </Field>

                <Field label={t("Address")} className="sm:col-span-2">
                  <Input
                    value={merchantForm.address}
                    onChange={(e) =>
                      setMerchantForm({
                        ...merchantForm,
                        address: e.target.value,
                      })
                    }
                    placeholder={t("Shop 4, Tariq Road")}
                  />
                </Field>
              </div>

              <Button
                className="mt-4"
                onClick={saveMerchant}
                disabled={merchantBusy}
              >
                {merchantBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Store className="h-4 w-4" />
                )}
                {t("Create merchant QR")}
              </Button>
            </Card>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                <StatCard
                  label={t("Today")}
                  value={formatPKR(
                    merchantApi.data.sales?.todayMinor ?? "0"
                  )}
                  hint={t("Completed QR sales")}
                  tone="emerald"
                />
                <StatCard
                  label={t("This month")}
                  value={formatPKR(
                    merchantApi.data.sales?.monthMinor ?? "0"
                  )}
                  hint={t("Completed QR sales")}
                />
                <StatCard
                  label={t("Payments")}
                  value={String(merchantApi.data.sales?.count ?? 0)}
                  hint={t("All time")}
                />
              </div>

              <div className="grid gap-4 lg:grid-cols-[0.8fr_1.2fr]">
                <Card className="p-5 text-center">
                  <CardHeader
                    title={merchantApi.data.merchant.businessName}
                    subtitle={`${t("Merchant QR")} · ${t(merchantApi.data.merchant.status)}`}
                  />

                  <img
                    src={`/api/qr/image?text=${encodeURIComponent(merchantApi.data.merchant.payload)}`}
                    alt={t("Merchant payment QR")}
                    className="mx-auto mt-4 h-52 w-52 rounded-xl bg-mist p-2"
                  />

                  <p className="mt-2 font-mono text-[11px] text-white/89">
                    {merchantApi.data.merchant.qrCode}
                  </p>

                  <Button
                    size="sm"
                    variant="secondary"
                    className="mt-2"
                    onClick={() =>
                      copy(merchantApi.data!.merchant!.qrCode)
                    }
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {t("Copy code")}
                  </Button>
                </Card>

                <Card>
                  <CardHeader
                    title={t("Recent sales")}
                    subtitle={t("Customer QR payments to this business.")}
                  />

                  {!merchantApi.data.sales?.payments.length ? (
                    <EmptyState
                      icon={<Store className="h-5 w-5" />}
                      title={t("No sales yet")}
                      description={t("Share the merchant QR to take the first payment.")}
                    />
                  ) : (
                    <ul className="mt-3 divide-y divide-white/5">
                      {merchantApi.data.sales.payments.map((p) => (
                        <li
                          key={p.id}
                          className="flex items-center justify-between gap-3 px-5 py-3 text-xs"
                        >
                          <div>
                            <p className="font-mono text-white/94">
                              {p.reference}
                            </p>
                            <p className="text-[10px] text-white/85">
                              {formatDateTime(p.createdAt)}
                            </p>
                          </div>

                          <div className="text-right">
                            <p className="font-semibold text-white">
                              {formatPKR(p.amountMinor)}
                            </p>
                            <Badge tone={statusTone(p.status)}>
                              {t(p.status)}
                            </Badge>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
