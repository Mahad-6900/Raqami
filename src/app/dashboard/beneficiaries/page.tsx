"use client";

import { useState } from "react";
import Link from "next/link";
import { Plus, Search, Send, Star, Trash2, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import { useI18n } from "@/components/i18n/language-provider";
import { PageHeader } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import {
  Badge,
  Card,
  Dialog,
  DialogContent,
  EmptyState,
  Skeleton,
} from "@/components/ui/primitives";
import { api, ApiError } from "@/lib/api-client";
import { useApi } from "@/lib/use-api";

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

type Bank = { code: string; name: string; kind: string };

export default function BeneficiariesPage() {
  const { t } = useI18n();
  const { data, loading, reload } = useApi<{ beneficiaries: Beneficiary[] }>("/api/beneficiaries");
  const { data: bankData } = useApi<{ banks: Bank[] }>("/api/banks");
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    displayName: "",
    accountTitle: "",
    accountNumber: "",
    iban: "",
    bankCode: "HBL",
    isFavorite: false,
  });

  const list = (data?.beneficiaries ?? []).filter((b) =>
    !search.trim()
      ? true
      : `${b.displayName} ${b.bankName} ${b.accountNumber}`.toLowerCase().includes(search.toLowerCase())
  );

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post("/api/beneficiaries", form);
      toast.success(t("Beneficiary added"));
      setOpen(false);
      setForm({ displayName: "", accountTitle: "", accountNumber: "", iban: "", bankCode: "HBL", isFavorite: false });
      await reload(true);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Could not add the beneficiary."));
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    try {
      await api.delete(`/api/beneficiaries?id=${id}`);
      toast.success(t("Beneficiary removed"));
      await reload(true);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Could not remove the beneficiary."));
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("Beneficiaries")}
        subtitle={t("Save the people and businesses you pay most often.")}
        action={
          <Button size="sm" onClick={() => setOpen(true)}>
            <UserPlus className="h-3.5 w-3.5" /> {t("Add beneficiary")}
          </Button>
        }
      />

      <Card className="p-4">
        <div className="relative max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/84" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("Search name, bank or account")}
            className="ps-9"
            aria-label={t("Search beneficiaries")}
          />
        </div>
      </Card>

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-32 rounded-2xl" />
          ))}
        </div>
      ) : !list.length ? (
        <Card>
          <EmptyState
            icon={<Users className="h-5 w-5" />}
            title={t("No beneficiaries yet")}
            description={t("Add a beneficiary, or save one automatically when you send money.")}
            action={
              <Button size="sm" onClick={() => setOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> {t("Add your first")}
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((b) => (
            <Card key={b.id} className="p-4">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald/20 bg-emerald/10 text-xs font-bold text-mint">
                  {b.displayName.slice(0, 2).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate text-sm font-semibold text-white">{b.displayName}</p>
                    {b.isFavorite && <Star className="h-3 w-3 shrink-0 fill-mint text-mint" />}
                  </div>
                  <p className="truncate text-[11px] text-white/86">{b.bankName}</p>
                </div>
                <Badge tone="slate">{b.kind}</Badge>
              </div>
              <div className="mt-3 space-y-1 text-[11px]">
                <p className="flex justify-between gap-2">
                  <span className="text-white/85">{t("Title")}</span>
                  <span className="truncate text-white/95">{b.accountTitle}</span>
                </p>
                <p className="flex justify-between gap-2">
                  <span className="text-white/85">{t("Account")}</span>
                  <span className="truncate font-mono text-white/95">{b.accountNumber}</span>
                </p>
                {b.iban && (
                  <p className="flex justify-between gap-2">
                    <span className="text-white/85">IBAN</span>
                    <span className="truncate font-mono text-white/95">{b.iban}</span>
                  </p>
                )}
              </div>
              <div className="mt-3 flex gap-2">
                <Button asChild size="sm" variant="outline" className="flex-1">
                  <Link href={`/dashboard/transfer?bank=${b.bankCode}&account=${b.accountNumber}`}>
                    <Send className="h-3 w-3" /> {t("Send")}
                  </Link>
                </Button>
                <Button size="sm" variant="ghost" onClick={() => remove(b.id)} aria-label={t("Remove beneficiary")}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <div className="rounded-xl border border-emerald/20 bg-emerald/6 px-3.5 py-2.5 text-[11px] leading-relaxed text-soft/80">
        {t("Confirm the account title and number before you send money. RAQAMI does not validate beneficiary details with the receiving bank.")}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title={t("Add beneficiary")} description={t("Details are not verified against a real bank.")}>
          <form onSubmit={add} className="space-y-3.5">
            <Field label={t("Display name")} htmlFor="displayName">
              <Input
                id="displayName"
                required
                value={form.displayName}
                onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                placeholder={t("Enter a name for this beneficiary")}
              />
            </Field>
            <Field label={t("Bank or wallet")} htmlFor="bankCode">
              <Select
                id="bankCode"
                value={form.bankCode}
                onChange={(e) => setForm({ ...form, bankCode: e.target.value })}
              >
                {(bankData?.banks ?? []).map((b) => (
                  <option key={b.code} value={b.code}>
                    {b.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t("Account title")} htmlFor="accountTitle">
              <Input
                id="accountTitle"
                required
                value={form.accountTitle}
                onChange={(e) => setForm({ ...form, accountTitle: e.target.value })}
                placeholder={t("Enter the account title")}
              />
            </Field>
            <Field label={t("Account number")} htmlFor="accountNumber">
              <Input
                id="accountNumber"
                required
                value={form.accountNumber}
                onChange={(e) => setForm({ ...form, accountNumber: e.target.value })}
                placeholder={t("Enter the account number")}
              />
            </Field>
            <Field label={t("IBAN (optional)")} htmlFor="iban">
              <Input
                id="iban"
                value={form.iban}
                onChange={(e) => setForm({ ...form, iban: e.target.value })}
                placeholder={t("Enter the IBAN")}
              />
            </Field>
            <label className="flex items-center gap-2 text-xs text-white/90">
              <input
                type="checkbox"
                checked={form.isFavorite}
                onChange={(e) => setForm({ ...form, isFavorite: e.target.checked })}
                className="h-4 w-4 accent-emerald"
              />
              {t("Mark as favourite")}
            </label>
            <div className="flex gap-2">
              <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
                {t("Cancel")}
              </Button>
              <Button type="submit" className="flex-1" loading={busy}>
                {t("Save beneficiary")}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
