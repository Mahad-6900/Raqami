"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, ReceiptText, Search } from "lucide-react";
import { useI18n } from "@/components/i18n/language-provider";
import { PageHeader } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { Badge, Card, EmptyState, Skeleton, statusTone } from "@/components/ui/primitives";
import { useApi } from "@/lib/use-api";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { formatDateTime, formatPKR } from "@/lib/utils";

type Row = {
  id: string;
  reference: string;
  customer: string;
  customerEmail: string;
  description: string;
  type: string;
  status: string;
  channel: string;
  amountMinor: string;
  feeMinor: string;
  failureReason: string | null;
  createdAt: string;
};

type Response = {
  transactions: Row[];
  pagination: { page: number; pageSize: number; total: number; pages: number };
};

export default function AdminTransactionsPage() {
  const { t } = useI18n();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("ALL");
  const [type, setType] = useState("ALL");
  const [page, setPage] = useState(1);
  const debouncedQ = useDebouncedValue(q, 250);

  const { data, loading } = useApi<Response>(
    `/api/admin/transactions?q=${encodeURIComponent(debouncedQ)}&status=${status}&type=${type}&page=${page}`
  );

  return (
    <div className="space-y-4">
      <PageHeader title={t("Transaction monitoring")} subtitle={t("Every customer movement across wallet, bank and biller channels.")} />

      <Card>
        <div className="flex flex-col gap-2 p-4 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/84" />
            <Input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder={t("Search reference, customer or account")}
              className="ps-9"
              aria-label={t("Search transactions")}
            />
          </div>
          <Select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="sm:w-40"
            aria-label={t("Status filter")}
          >
            {["ALL", "COMPLETED", "PENDING", "FAILED", "REVERSED"].map((s) => (
              <option key={s} value={s}>
                {s === "ALL" ? t("All statuses") : t(s)}
              </option>
            ))}
          </Select>
          <Select
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              setPage(1);
            }}
            className="sm:w-40"
            aria-label={t("Type filter")}
          >
            {["ALL", "TRANSFER", "BILL", "TOPUP", "DEPOSIT", "WITHDRAWAL", "CARD"].map((item) => (
              <option key={item} value={item}>
                {item === "ALL" ? t("All types") : t(item)}
              </option>
            ))}
          </Select>
        </div>

        {loading && !data ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : !data?.transactions.length ? (
          <EmptyState icon={<ReceiptText className="h-5 w-5" />} title={t("No transactions")} description={t("Change the filters.")} />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[840px] text-left text-xs">
                <thead>
                  <tr className="border-y border-white/6 text-[10px] uppercase tracking-wider text-white/85">
                    <th className="px-4 py-2.5 font-medium">{t("Customer")}</th>
                    <th className="px-4 py-2.5 font-medium">{t("Reference")}</th>
                    <th className="px-4 py-2.5 font-medium">{t("Description")}</th>
                    <th className="px-4 py-2.5 font-medium">{t("Channel")}</th>
                    <th className="px-4 py-2.5 font-medium">{t("Date")}</th>
                    <th className="px-4 py-2.5 font-medium">{t("Status")}</th>
                    <th className="px-4 py-2.5 text-end font-medium">{t("Amount")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {data.transactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-2.5">
                        <p className="text-white/96">{tx.customer}</p>
                        <p className="text-[10px] text-white/84">{tx.customerEmail}</p>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[10px] text-white/88">{tx.reference}</td>
                      <td className="px-4 py-2.5">
                        <p className="text-white/95">{tx.description}</p>
                        {tx.failureReason && <p className="text-[10px] text-red-400/80">{tx.failureReason}</p>}
                      </td>
                      <td className="px-4 py-2.5 text-white/88">{t(tx.channel)}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap text-white/86">{formatDateTime(tx.createdAt)}</td>
                      <td className="px-4 py-2.5">
                        <Badge tone={statusTone(tx.status)}>{t(tx.status)}</Badge>
                      </td>
                      <td className="px-4 py-2.5 text-end text-white/98">{formatPKR(tx.amountMinor)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-white/6 px-4 py-3">
              <p className="text-[11px] text-white/85">
                {t("{total} rows · page {page} of {pages}", { total: data.pagination.total, page: data.pagination.page, pages: data.pagination.pages })}
              </p>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  <ChevronLeft className="h-3.5 w-3.5" /> {t("Previous")}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page >= data.pagination.pages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  {t("Next")} <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
