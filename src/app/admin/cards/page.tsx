"use client";

import { useState } from "react";
import { CreditCard } from "lucide-react";
import { toast } from "sonner";
import { useI18n } from "@/components/i18n/language-provider";
import { PageHeader } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { Badge, Card, CardHeader, EmptyState, Skeleton, statusTone } from "@/components/ui/primitives";
import { api, ApiError } from "@/lib/api-client";
import { useApi } from "@/lib/use-api";
import { formatDateTime } from "@/lib/utils";

type Application = {
  id: string;
  reference: string;
  customer: string;
  email: string;
  fullName: string;
  city: string;
  contactNumber: string;
  deliveryAddress: string;
  postalCode: string;
  cardType: string;
  tier: string;
  status: string;
  reviewNote: string | null;
  createdAt: string;
};

type CardRow = {
  id: string;
  customer: string;
  email: string;
  maskedNumber: string;
  tier: string;
  cardType: string;
  status: string;
  network: string;
  createdAt: string;
};

const NEXT_STATUS: Record<string, string[]> = {
  SUBMITTED: ["UNDER_REVIEW", "REJECTED"],
  UNDER_REVIEW: ["APPROVED", "REJECTED"],
  APPROVED: ["DISPATCHED", "DELIVERED"],
  DISPATCHED: ["DELIVERED"],
  DELIVERED: [],
  REJECTED: [],
};

export default function AdminCardsPage() {
  const { t } = useI18n();
  const { data, loading, reload } = useApi<{ applications: Application[]; cards: CardRow[] }>("/api/admin/cards");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  async function update(applicationId: string, status: string) {
    setBusyId(applicationId);
    try {
      await api.patch("/api/admin/cards", { applicationId, status, note: notes[applicationId] });
      toast.success(t("Application updated"));
      await reload(true);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Update failed."));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("Card applications")}
        subtitle={t("Approve card requests, move them through dispatch, and monitor issued cards.")}
      />

      {loading && !data ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-40 rounded-2xl" />
          ))}
        </div>
      ) : (
        <>
          <div className="space-y-3">
            {!data?.applications.length && (
              <Card>
                <EmptyState icon={<CreditCard className="h-5 w-5" />} title={t("No applications")} description={t("Customers have not applied yet.")} />
              </Card>
            )}
            {data?.applications.map((a) => (
              <Card key={a.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-white">
                      {t(a.tier)} {t(a.cardType)} {t("card")}
                    </p>
                    <p className="text-[11px] text-white/86">
                      {a.customer} · {a.email}
                    </p>
                  </div>
                  <div className="text-right">
                    <Badge tone={statusTone(a.status)}>{t(a.status)}</Badge>
                    <p className="mt-1 font-mono text-[10px] text-white/84">{a.reference}</p>
                  </div>
                </div>

                <div className="mt-3 grid gap-2 text-[11px] sm:grid-cols-3">
                  <div>
                    <p className="text-white/84">{t("Delivery")}</p>
                    <p className="text-white/94">
                      {a.deliveryAddress}, {a.city} {a.postalCode}
                    </p>
                  </div>
                  <div>
                    <p className="text-white/84">{t("Contact")}</p>
                    <p className="text-white/94">{a.contactNumber}</p>
                  </div>
                  <div>
                    <p className="text-white/84">{t("Submitted")}</p>
                    <p className="text-white/94">{formatDateTime(a.createdAt)}</p>
                  </div>
                </div>

                {NEXT_STATUS[a.status]?.length ? (
                  <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                    <Input
                      value={notes[a.id] ?? ""}
                      onChange={(e) => setNotes({ ...notes, [a.id]: e.target.value })}
                      placeholder={t("Review note (optional)")}
                      className="flex-1"
                    />
                    <div className="flex flex-wrap gap-2">
                      {NEXT_STATUS[a.status].map((next) => (
                        <Button
                          key={next}
                          size="sm"
                          variant={next === "REJECTED" ? "danger" : next === "APPROVED" ? "primary" : "secondary"}
                          loading={busyId === a.id}
                          onClick={() => update(a.id, next)}
                        >
                          {next === "APPROVED" ? t("Approve & issue") : t(next)}
                        </Button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="mt-3 text-[11px] text-white/85">
                    {a.status === "REJECTED" ? `${t("Rejected")}: ${a.reviewNote ?? t("No note.")}` : t("No further steps.")}
                  </p>
                )}
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader title={t("Issued cards")} subtitle={t("Masked numbers only")} action={<Badge tone="emerald">{t("Active")}</Badge>} />
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[620px] text-left text-xs">
                <thead>
                  <tr className="border-y border-white/6 text-[10px] uppercase tracking-wider text-white/85">
                    <th className="px-4 py-2 font-medium">{t("Customer")}</th>
                    <th className="px-4 py-2 font-medium">{t("Card")}</th>
                    <th className="px-4 py-2 font-medium">{t("Type")}</th>
                    <th className="px-4 py-2 font-medium">{t("Issued")}</th>
                    <th className="px-4 py-2 font-medium">{t("Status")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {data?.cards.map((c) => (
                    <tr key={c.id}>
                      <td className="px-4 py-2.5">
                        <p className="text-white/96">{c.customer}</p>
                        <p className="text-[10px] text-white/84">{c.email}</p>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-white/91">{c.maskedNumber}</td>
                      <td className="px-4 py-2.5 text-white/88">
                        {c.tier} · {c.cardType}
                      </td>
                      <td className="px-4 py-2.5 text-white/86">{formatDateTime(c.createdAt)}</td>
                      <td className="px-4 py-2.5">
                        <Badge tone={statusTone(c.status)}>{t(c.status)}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
