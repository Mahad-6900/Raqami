"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, Search, Users } from "lucide-react";
import { useI18n } from "@/components/i18n/language-provider";
import { PageHeader } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { Badge, Card, EmptyState, Skeleton, statusTone } from "@/components/ui/primitives";
import { useApi } from "@/lib/use-api";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { formatDateTime, formatPKR } from "@/lib/utils";

type Customer = {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  status: string;
  createdAt: string;
  city: string | null;
  accountNumber: string | null;
  balanceMinor: string;
  walletStatus: string | null;
  kycStatus: string;
  cards: number;
};

type Response = {
  customers: Customer[];
  pagination: { page: number; pageSize: number; total: number; pages: number };
};

export default function AdminCustomersPage() {
  const { t } = useI18n();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("ALL");
  const [page, setPage] = useState(1);
  const debouncedQ = useDebouncedValue(q, 250);
  const { data, loading } = useApi<Response>(`/api/admin/customers?q=${encodeURIComponent(debouncedQ)}&status=${status}&page=${page}`);

  return (
    <div className="space-y-4">
      <PageHeader title={t("Customers")} subtitle={t("Search every customer, wallet and KYC status.")} />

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
              placeholder={t("Search name, email, phone or account")}
              className="ps-9"
              aria-label={t("Search customers")}
            />
          </div>
          <Select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="sm:w-48"
            aria-label={t("Filter by status")}
          >
            <option value="ALL">{t("All statuses")}</option>
            <option value="ACTIVE">{t("Active")}</option>
            <option value="SUSPENDED">{t("Suspended")}</option>
            <option value="CLOSED">{t("Closed")}</option>
          </Select>
        </div>

        {loading && !data ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : !data?.customers.length ? (
          <EmptyState icon={<Users className="h-5 w-5" />} title={t("No customers found")} description={t("Change the search or filter.")} />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-xs">
                <thead>
                  <tr className="border-y border-white/6 text-[10px] uppercase tracking-wider text-white/85">
                    <th className="px-4 py-2.5 font-medium">{t("Customer")}</th>
                    <th className="px-4 py-2.5 font-medium">{t("Account")}</th>
                    <th className="px-4 py-2.5 font-medium">KYC</th>
                    <th className="px-4 py-2.5 font-medium">{t("Cards")}</th>
                    <th className="px-4 py-2.5 font-medium">{t("Wallet")}</th>
                    <th className="px-4 py-2.5 text-end font-medium">{t("Balance")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {data.customers.map((c) => (
                    <tr key={c.id} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/6 text-[10px] font-semibold text-white/94">
                            {c.fullName.slice(0, 2).toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-[12px] font-medium text-white">{c.fullName}</p>
                            <p className="truncate text-[10px] text-white/85">{c.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-mono text-[11px] text-white/94">{c.accountNumber ?? "—"}</p>
                        <p className="text-[10px] text-white/84">{c.city ?? "—"}</p>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={statusTone(c.kycStatus)}>{t(c.kycStatus)}</Badge>
                      </td>
                      <td className="px-4 py-3 text-white/90">{c.cards}</td>
                      <td className="px-4 py-3">
                        <Badge tone={statusTone(c.walletStatus ?? "ACTIVE")}>{c.walletStatus ? t(c.walletStatus) : "—"}</Badge>
                      </td>
                      <td className="px-4 py-3 text-end">
                        <p className="text-[12px] font-semibold text-white">{formatPKR(c.balanceMinor)}</p>
                        <p className="text-[10px] text-white/84">{t("since")} {formatDateTime(c.createdAt)}</p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-white/6 px-4 py-3">
              <p className="text-[11px] text-white/85">
                {t("{total} customers · page {page} of {pages}", { total: data.pagination.total, page: data.pagination.page, pages: data.pagination.pages })}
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
