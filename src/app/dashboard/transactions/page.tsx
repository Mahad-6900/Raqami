"use client";

import { useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Filter,
  ReceiptText,
  Search,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useI18n } from "@/components/i18n/language-provider";
import { ListSkeleton, PageHeader, TxIcon } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import {
  Badge,
  Card,
  CardHeader,
  Dialog,
  DialogClose,
  DialogContent,
  EmptyState,
  statusTone,
} from "@/components/ui/primitives";
import { useApi } from "@/lib/use-api";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { cn, formatDateTime, formatPKR } from "@/lib/utils";

type Tx = {
  id: string;
  reference: string;
  type: string;
  direction: string;
  status: string;
  amountMinor: string;
  feeMinor: string;
  currency: string;
  channel: string;
  counterpartyName: string | null;
  counterpartyAccount: string | null;
  counterpartyBank: string | null;
  description: string;
  failureReason: string | null;
  createdAt: string;
  completedAt: string | null;
};

type Response = {
  transactions: Tx[];
  pagination: { page: number; pageSize: number; total: number; pages: number };
  summary: { inflowMinor: string; outflowMinor: string };
};

const TYPES = ["ALL", "TRANSFER", "BILL", "TOPUP", "DEPOSIT", "WITHDRAWAL", "CARD"];
const STATUSES = ["ALL", "COMPLETED", "PENDING", "FAILED", "REVERSED"];

export default function TransactionsPage() {
  const { t } = useI18n();
  const [q, setQ] = useState("");
  const [type, setType] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [direction, setDirection] = useState("ALL");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Tx | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const debouncedQ = useDebouncedValue(q, 250);

  const query = new URLSearchParams({
    q: debouncedQ,
    type,
    status,
    direction,
    page: String(page),
    pageSize: "10",
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
  }).toString();

  const { data, loading } = useApi<Response>(`/api/transactions?${query}`);

  function copy(text: string, label: string) {
    navigator.clipboard
      .writeText(text)
      .then(() => toast.success(`${label} ${t("copied")}`))
      .catch(() => toast.error(t("Could not copy")));
  }

  function clearFilters() {
    setQ("");
    setType("ALL");
    setStatus("ALL");
    setDirection("ALL");
    setFrom("");
    setTo("");
    setPage(1);
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("Transactions")}
        subtitle={t("Search, filter and print any wallet movement.")}
        action={
          <Button asChild variant="secondary" size="sm">
            <a href={`/api/transactions/export?${from ? `from=${from}` : ""}${to ? `&to=${to}` : ""}`} download>
              <Download className="h-3.5 w-3.5" /> {t("Export CSV")}
            </a>
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-emerald/20 bg-emerald/6 p-4">
          <p className="text-[11px] uppercase tracking-wider text-white/86">{t("Total inflow")}</p>
          <p className="mt-1.5 font-display text-xl font-bold text-mint">{formatPKR(data?.summary.inflowMinor ?? 0)}</p>
        </div>
        <div className="rounded-2xl border border-white/8 bg-ink-2/60 p-4">
          <p className="text-[11px] uppercase tracking-wider text-white/86">{t("Total outflow")}</p>
          <p className="mt-1.5 font-display text-xl font-bold text-white">{formatPKR(data?.summary.outflowMinor ?? 0)}</p>
        </div>
        <div className="rounded-2xl border border-white/8 bg-ink-2/60 p-4">
          <p className="text-[11px] uppercase tracking-wider text-white/86">{t("Records")}</p>
          <p className="mt-1.5 font-display text-xl font-bold text-white">{data?.pagination.total ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-white/8 bg-ink-2/60 p-4">
          <p className="text-[11px] uppercase tracking-wider text-white/86">{t("Page")}</p>
          <p className="mt-1.5 font-display text-xl font-bold text-white">
            {data?.pagination.page ?? 1} / {data?.pagination.pages ?? 1}
          </p>
        </div>
      </div>

      <Card>
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/84" />
            <Input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder={t("Search reference, name or account")}
              className="ps-9"
              aria-label={t("Search transactions")}
            />
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" size="md" onClick={() => setShowFilters((v) => !v)}>
              <Filter className="h-4 w-4" /> {t("Filters")}
            </Button>
            {(q || type !== "ALL" || status !== "ALL" || direction !== "ALL" || from || to) && (
              <Button variant="ghost" size="md" onClick={clearFilters}>
                <X className="h-4 w-4" /> {t("Clear")}
              </Button>
            )}
          </div>
        </div>

        {showFilters && (
          <div className="grid gap-3 border-t border-white/6 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label={t("Type")}>
              <Select
                value={type}
                onChange={(e) => {
                  setType(e.target.value);
                  setPage(1);
                }}
              >
                {TYPES.map((item) => (
                  <option key={item} value={item}>
                    {item === "ALL" ? t("All types") : t(item)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t("Status")}>
              <Select
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s === "ALL" ? t("All statuses") : t(s)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t("Direction")}>
              <Select
                value={direction}
                onChange={(e) => {
                  setDirection(e.target.value);
                  setPage(1);
                }}
              >
                <option value="ALL">{t("Money in and out")}</option>
                <option value="CREDIT">{t("Money in")}</option>
                <option value="DEBIT">{t("Money out")}</option>
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label={t("From")}>
                <Input
                  type="date"
                  value={from}
                  onChange={(e) => {
                    setFrom(e.target.value);
                    setPage(1);
                  }}
                />
              </Field>
              <Field label={t("To")}>
                <Input
                  type="date"
                  value={to}
                  onChange={(e) => {
                    setTo(e.target.value);
                    setPage(1);
                  }}
                />
              </Field>
            </div>
          </div>
        )}

        {loading && !data ? (
          <ListSkeleton rows={7} />
        ) : !data?.transactions.length ? (
          <EmptyState
            icon={<ReceiptText className="h-5 w-5" />}
            title={t("No transactions match")}
            description={t("Change the filters or search term and try again.")}
            action={
              <Button variant="outline" size="sm" onClick={clearFilters}>
                {t("Clear filters")}
              </Button>
            }
          />
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead>
                  <tr className="border-y border-white/6 text-[10px] uppercase tracking-wider text-white/85">
                    <th className="px-4 py-2.5 font-medium">{t("Transaction")}</th>
                    <th className="px-4 py-2.5 font-medium">{t("Reference")}</th>
                    <th className="px-4 py-2.5 font-medium">{t("Date")}</th>
                    <th className="px-4 py-2.5 font-medium">{t("Status")}</th>
                    <th className="px-4 py-2.5 text-end font-medium">{t("Amount")}</th>
                    <th className="px-4 py-2.5" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {data.transactions.map((tx) => (
                    <tr key={tx.id} className="transition hover:bg-white/[0.02]">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <TxIcon direction={tx.direction} type={tx.type} />
                          <div className="min-w-0">
                            <p className="truncate text-[13px] text-white">{tx.description}</p>
                            <p className="truncate text-[11px] text-white/85">
                              {tx.counterpartyName ?? "RAQAMI"} · {t(tx.channel)}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-white/88">{tx.reference}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-[11px] text-white/89">{formatDateTime(tx.createdAt)}</td>
                      <td className="px-4 py-3">
                        <Badge tone={statusTone(tx.status)}>{t(tx.status)}</Badge>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-end">
                        <p className={cn("text-[13px] font-semibold", tx.direction === "CREDIT" ? "text-mint" : "text-white")}>
                          {tx.direction === "CREDIT" ? "+" : "−"} {formatPKR(tx.amountMinor)}
                        </p>
                        {BigInt(tx.feeMinor) > 0n && (
                          <p className="text-[10px] text-white/84">{t("fee")} {formatPKR(tx.feeMinor)}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-end">
                        <Button variant="ghost" size="sm" onClick={() => setSelected(tx)}>
                          {t("Receipt")}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <div className="divide-y divide-white/5 sm:hidden">
              {data.transactions.map((tx) => (
                <button
                  key={tx.id}
                  onClick={() => setSelected(tx)}
                  className="flex w-full items-center gap-3 px-4 py-3 text-start"
                >
                  <TxIcon direction={tx.direction} type={tx.type} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] text-white">{tx.description}</p>
                    <p className="truncate text-[10px] text-white/85">
                      {formatDateTime(tx.createdAt)} · {tx.reference}
                    </p>
                    <div className="mt-1">
                      <Badge tone={statusTone(tx.status)}>{t(tx.status)}</Badge>
                    </div>
                  </div>
                  <p className={cn("text-[13px] font-semibold", tx.direction === "CREDIT" ? "text-mint" : "text-white")}>
                    {tx.direction === "CREDIT" ? "+" : "−"}
                    {formatPKR(tx.amountMinor, { compact: true })}
                  </p>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/6 px-4 py-3">
              <p className="text-[11px] text-white/85">
                {t("Showing {from}–{to} of {total}", {
                  from: (data.pagination.page - 1) * data.pagination.pageSize + 1,
                  to: Math.min(data.pagination.page * data.pagination.pageSize, data.pagination.total),
                  total: data.pagination.total,
                })}
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={data.pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> {t("Previous")}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={data.pagination.page >= data.pagination.pages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  {t("Next")} <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>

      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)}>
        {selected && (
          <DialogContent title={t("Transaction receipt")} description={t("Recorded on the RAQAMI ledger.")}>
            <div className="print-receipt receipt-sheet rounded-2xl border border-[#dbe5e0] p-5">
              <div className="flex items-center justify-between">
                <Badge tone={statusTone(selected.status)}>{selected.status}</Badge>
                <span className="text-[10px] font-medium text-black/50">{t(selected.channel)}</span>
              </div>
              <p className="mt-4 break-words text-center font-display text-2xl font-bold text-black">
                {selected.direction === "CREDIT" ? "+" : "−"} {formatPKR(selected.amountMinor)}
              </p>
              <p className="mt-1 text-center text-xs text-black/60">{selected.description}</p>
              <div className="mt-5 space-y-2 text-xs">
                {[
                  [t("Reference"), selected.reference],
                  [t("Date"), formatDateTime(selected.createdAt)],
                  [t("Type"), t(selected.type)],
                  [t("To / from"), selected.counterpartyName ?? "RAQAMI"],
                  [t("Account"), selected.counterpartyAccount ?? "—"],
                  [t("Bank"), selected.counterpartyBank ?? "—"],
                  [t("Fee"), formatPKR(selected.feeMinor)],
                  [t("Failure reason"), selected.failureReason ?? "—"],
                ].map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-3">
                    <span className="shrink-0 text-black/55">{label}</span>
                    <span className="min-w-0 break-words text-right font-semibold text-black">{value}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={() => copy(selected.reference, t("Reference"))}>
                <Copy className="h-3.5 w-3.5" /> {t("Copy reference")}
              </Button>
              <Button variant="outline" size="sm" onClick={() => window.print()}>
                {t("Download / print")}
              </Button>
              <DialogClose asChild>
                <Button variant="ghost" size="sm" className="ml-auto">
                  {t("Close")}
                </Button>
              </DialogClose>
            </div>
          </DialogContent>
        )}
      </Dialog>

      <div className="flex flex-wrap gap-3 text-[11px] text-white/84">
        <span className="flex items-center gap-1">
          <ArrowDownLeft className="h-3 w-3 text-mint" /> {t("Money in")}
        </span>
        <span className="flex items-center gap-1">
          <ArrowUpRight className="h-3 w-3" /> {t("Money out")}
        </span>
        <span>{t("CSV export includes every row for the selected date range.")}</span>
      </div>
    </div>
  );
}
