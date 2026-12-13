"use client";

import { useState } from "react";
import { Check, ShieldCheck, X } from "lucide-react";
import { toast } from "sonner";
import { useI18n } from "@/components/i18n/language-provider";
import { PageHeader } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { Badge, Card, EmptyState, Skeleton, statusTone } from "@/components/ui/primitives";
import { api, ApiError } from "@/lib/api-client";
import { useApi } from "@/lib/use-api";
import { formatDateTime } from "@/lib/utils";

type KycRow = {
  id: string;
  userId: string;
  customer: string;
  email: string;
  cnic: string;
  dob: string | null;
  address: string | null;
  status: string;
  reviewNote: string | null;
  submittedAt: string;
};

export default function AdminKycPage() {
  const { t } = useI18n();
  const [status, setStatus] = useState("ALL");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const { data, loading, reload } = useApi<{ records: KycRow[] }>(`/api/admin/kyc?status=${status}`);

  async function review(userId: string, decision: "VERIFIED" | "REJECTED") {
    setBusyId(userId);
    try {
      await api.patch("/api/admin/kyc", { userId, status: decision, note: notes[userId] });
      toast.success(decision === "VERIFIED" ? t("KYC verified") : t("KYC rejected"));
      await reload(true);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Review failed."));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("KYC review")}
        subtitle={t("Approve or reject identity checks. Decisions notify the customer instantly.")}
        action={
          <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-44" aria-label={t("Filter KYC status")}>
            <option value="ALL">{t("All records")}</option>
            <option value="PENDING">{t("Pending")}</option>
            <option value="VERIFIED">{t("Verified")}</option>
            <option value="REJECTED">{t("Rejected")}</option>
          </Select>
        }
      />

      {loading && !data ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-36 rounded-2xl" />
          ))}
        </div>
      ) : !data?.records.length ? (
        <Card>
          <EmptyState icon={<ShieldCheck className="h-5 w-5" />} title={t("No KYC records")} description={t("Change the filter.")} />
        </Card>
      ) : (
        <div className="space-y-3">
          {data.records.map((r) => (
            <Card key={r.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-white">{r.customer}</p>
                  <p className="text-[11px] text-white/86">{r.email}</p>
                </div>
                <Badge tone={statusTone(r.status)}>{t(r.status)}</Badge>
              </div>

              <div className="mt-3 grid gap-3 text-[11px] sm:grid-cols-4">
                <div>
                  <p className="text-white/84">CNIC</p>
                  <p className="mt-0.5 font-mono text-white/95">{r.cnic}</p>
                </div>
                <div>
                  <p className="text-white/84">{t("Date of birth")}</p>
                  <p className="mt-0.5 text-white/95">{r.dob ?? "—"}</p>
                </div>
                <div className="sm:col-span-2">
                  <p className="text-white/84">{t("Address")}</p>
                  <p className="mt-0.5 text-white/95">{r.address ?? "—"}</p>
                </div>
              </div>
              <p className="mt-2 text-[10px] text-white/84">{t("Submitted")} {formatDateTime(r.submittedAt)}</p>

              {r.status === "PENDING" ? (
                <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                  <Input
                    value={notes[r.userId] ?? ""}
                    onChange={(e) => setNotes({ ...notes, [r.userId]: e.target.value })}
                    placeholder={t("Review note (optional, shown to the customer)")}
                    className="flex-1"
                  />
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      loading={busyId === r.userId}
                      onClick={() => review(r.userId, "VERIFIED")}
                    >
                      <Check className="h-3.5 w-3.5" /> {t("Approve")}
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      loading={busyId === r.userId}
                      onClick={() => review(r.userId, "REJECTED")}
                    >
                      <X className="h-3.5 w-3.5" /> {t("Reject")}
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="mt-3 rounded-lg border border-white/8 bg-ink/40 px-3 py-2 text-[11px] text-white/88">
                  {r.reviewNote ? `${t("Note")}: ${r.reviewNote}` : t("No review note recorded.")}
                </p>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
