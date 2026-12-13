"use client";

import { useState } from "react";
import { ArrowDownToLine, ArrowUpFromLine, Loader2, PiggyBank, Plus, Target, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, StatCard } from "@/components/dashboard/widgets";
import { Badge, Card, CardHeader, EmptyState, statusTone } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { useApi } from "@/lib/use-api";
import { api, ApiError, newIdempotencyKey } from "@/lib/api-client";
import { useI18n } from "@/components/i18n/language-provider";
import { formatDate, formatDateTime, formatPKR } from "@/lib/utils";

type Goal = {
  id: string;
  name: string;
  targetMinor: string;
  balanceMinor: string;
  targetDate: string | null;
  status: string;
  progress: number;
  contributions: Array<{ id: string; amountMinor: string; direction: string; createdAt: string }>;
};

type SavingsData = { totalMinor: string; goals: Goal[] };

export default function SavingsPage() {
  const { t } = useI18n();
  const { data, loading, reload } = useApi<SavingsData>("/api/savings");
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [busy, setBusy] = useState(false);

  const [selected, setSelected] = useState<Goal | null>(null);
  const [action, setAction] = useState<"contribute" | "withdraw">("contribute");
  const [amount, setAmount] = useState("");
  const [pin, setPin] = useState("");

  async function createGoal() {
    if (!name || !target) return toast.error(t("Enter a goal name and target."));
    setBusy(true);
    try {
      await api.post("/api/savings", { name, target, targetDate: targetDate || undefined });
      toast.success(t("Savings goal created"));
      setName("");
      setTarget("");
      setTargetDate("");
      setShowCreate(false);
      reload(true);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t("Could not create the goal."));
    } finally {
      setBusy(false);
    }
  }

  async function submitAction() {
    if (!selected || !amount || pin.length !== 4) return toast.error(t("Enter an amount and your 4 digit PIN."));
    setBusy(true);
    try {
      if (action === "contribute") {
        await api.post(`/api/savings/${selected.id}/contribute`, {
          amount,
          pin,
          idempotencyKey: newIdempotencyKey("sav"),
        });
        toast.success(t("Money added to your goal"));
      } else {
        await api.post(`/api/savings/${selected.id}/withdraw`, { amount, pin });
        toast.success(t("Money returned to your wallet"));
      }
      setAmount("");
      setPin("");
      setSelected(null);
      reload(true);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t("The savings update failed."));
    } finally {
      setBusy(false);
    }
  }

  async function removeGoal(goal: Goal) {
    if (!confirm(t("Delete {name}? Withdraw the balance first.", { name: goal.name }))) return;
    try {
      await api.delete(`/api/savings/${goal.id}`);
      toast.success(t("Goal closed"));
      reload(true);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t("Could not close the goal."));
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("savings.title")}
        subtitle={t("savings.subtitle")}
        action={
          <Button size="sm" onClick={() => setShowCreate((v) => !v)}>
            <Plus className="h-3.5 w-3.5" /> {t("savings.create")}
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label={t("Total saved")} value={formatPKR(data?.totalMinor ?? "0")} hint={t("Across all goals")} tone="emerald" />
        <StatCard label={t("Goals")} value={String(data?.goals.length ?? 0)} hint={t("Active pockets")} />
        <StatCard label={t("Ledger")} value={t("Balanced")} hint={t("Every movement is posted")} />
      </div>

      {showCreate && (
        <Card className="p-5">
          <CardHeader title={t("savings.create")} subtitle={t("Name the goal and set a target.")} />
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <Field label={t("Goal name")}><Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("Emergency fund")} /></Field>
            <Field label={t("Target (PKR)")}><Input value={target} onChange={(e) => setTarget(e.target.value)} inputMode="decimal" placeholder="100,000" /></Field>
            <Field label={t("Target date (optional)")}><Input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} /></Field>
          </div>
          <div className="mt-4 flex gap-2">
            <Button onClick={createGoal} disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Target className="h-4 w-4" />} {t("Create goal")}</Button>
            <Button variant="ghost" onClick={() => setShowCreate(false)}>{t("common.cancel")}</Button>
          </div>
        </Card>
      )}

      {selected && (
        <Card className="border-emerald/25 p-5">
          <CardHeader
            title={`${action === "contribute" ? t("savings.contribute") : t("savings.withdraw")} · ${selected.name}`}
            subtitle={action === "contribute" ? t("Money moves from your wallet into this goal.") : t("Money moves back from the goal to your wallet.")}
            action={<Badge tone="emerald">{formatPKR(selected.balanceMinor)}</Badge>}
          />
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <Field label={t("Amount (PKR)")}><Input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="1,000.00" /></Field>
            <Field label={t("common.pin")}><Input value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))} type="password" inputMode="numeric" maxLength={4} placeholder="••••" /></Field>
            <div className="flex items-end gap-2">
              <Button className="w-full" onClick={submitAction} disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : action === "contribute" ? <ArrowDownToLine className="h-4 w-4" /> : <ArrowUpFromLine className="h-4 w-4" />} {t("common.confirm")}</Button>
            </div>
          </div>
          <Button variant="ghost" size="sm" className="mt-2" onClick={() => setSelected(null)}>{t("common.cancel")}</Button>
        </Card>
      )}

      {loading && !data ? (
        <div className="grid gap-4 md:grid-cols-2">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton h-44 rounded-2xl" />)}</div>
      ) : !data?.goals.length ? (
        <Card><EmptyState icon={<PiggyBank className="h-5 w-5" />} title={t("No savings goals")} description={t("Create a goal and add money from your wallet.")} action={<Button size="sm" onClick={() => setShowCreate(true)}>{t("Create a goal")}</Button>} /></Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {data.goals.map((goal) => (
            <Card key={goal.id} className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald/20 bg-emerald/10 text-mint"><PiggyBank className="h-5 w-5" /></span>
                  <div>
                    <p className="text-sm font-semibold text-white">{goal.name}</p>
                    <p className="text-[11px] text-white/86">{goal.targetDate ? `${t("Target")} ${formatDate(goal.targetDate)}` : t("No target date")}</p>
                  </div>
                </div>
                <Badge tone={statusTone(goal.status)}>{t(goal.status)}</Badge>
              </div>

              <div className="mt-4 flex items-end justify-between">
                <p className="font-display text-xl font-bold text-white">{formatPKR(goal.balanceMinor)}</p>
                <p className="text-[11px] text-white/86">{t("of")} {formatPKR(goal.targetMinor)}</p>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/8">
                <div className="h-full rounded-full bg-gradient-to-r from-emerald to-mint transition-all" style={{ width: `${Math.max(2, goal.progress)}%` }} />
              </div>
              <p className="mt-1 text-[10px] text-white/84">{goal.progress}% {t("complete")}</p>

              <div className="mt-4 flex flex-wrap gap-2">
                <Button size="sm" onClick={() => { setSelected(goal); setAction("contribute"); setAmount(""); setPin(""); }}><ArrowDownToLine className="h-3.5 w-3.5" /> {t("savings.contribute")}</Button>
                <Button size="sm" variant="outline" onClick={() => { setSelected(goal); setAction("withdraw"); setAmount(""); setPin(""); }}><ArrowUpFromLine className="h-3.5 w-3.5" /> {t("savings.withdraw")}</Button>
                <Button size="sm" variant="ghost" onClick={() => removeGoal(goal)} aria-label={t("Delete goal")}><Trash2 className="h-3.5 w-3.5" /></Button>
              </div>

              {goal.contributions.length > 0 && (
                <div className="mt-4 border-t border-white/6 pt-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-white/84">{t("Recent activity")}</p>
                  <ul className="mt-2 space-y-1.5">
                    {goal.contributions.slice(0, 3).map((c) => (
                      <li key={c.id} className="flex justify-between text-[11px]">
                        <span className="text-white/88">{c.direction === "CONTRIBUTION" ? t("Added") : t("Withdrew")} · {formatDateTime(c.createdAt)}</span>
                        <span className={c.direction === "CONTRIBUTION" ? "text-mint" : "text-white/94"}>{formatPKR(c.amountMinor)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
