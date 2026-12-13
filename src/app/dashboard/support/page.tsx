"use client";

import { useState } from "react";
import { ChevronDown, LifeBuoy, Loader2, MessageSquare, Plus, Send } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, StatCard } from "@/components/dashboard/widgets";
import { Badge, Card, CardHeader, EmptyState, statusTone } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { useApi } from "@/lib/use-api";
import { api, ApiError } from "@/lib/api-client";
import { useI18n } from "@/components/i18n/language-provider";
import { formatDateTime, formatPKR } from "@/lib/utils";

type Ticket = {
  id: string;
  reference: string;
  category: string;
  subject: string;
  description: string;
  transactionId: string | null;
  status: string;
  priority: string;
  resolutionNote: string | null;
  createdAt: string;
  updatedAt: string;
  messages: Array<{ id: string; body: string; authorRole: string; createdAt: string }>;
};

type SupportData = {
  tickets: Ticket[];
  transactions: Array<{ id: string; reference: string; description: string; amountMinor: string; createdAt: string }>;
};

const CATEGORIES = [
  ["PAYMENT", "Payment problem"],
  ["CARD", "Card problem"],
  ["ACCOUNT", "Account access"],
  ["KYC", "KYC and limits"],
  ["DISPUTE", "Transaction dispute"],
  ["FRAUD", "Fraud or security"],
  ["OTHER", "Something else"],
] as const;

const FAQS = [
  ["How long does a bank transfer take?", "Bank transfers leave your wallet at once and stay pending until the partner bank confirms settlement. RAQAMI wallet transfers settle immediately."],
  ["My card payment failed but money left the wallet", "Open a ticket, choose Card problem and link the card transaction. A support agent will review the ledger entry."],
  ["How do I raise a dispute?", "Choose Transaction dispute, link the transaction and describe what went wrong. A dispute record is created with the ticket."],
  ["Can the AI assistant approve a refund?", "No. The assistant can explain the process. Only an authorised admin can approve a refund or dispute."],
] as const;

export default function SupportPage() {
  const { t } = useI18n();
  const { data, loading, reload } = useApi<SupportData>("/api/support");
  const [showNew, setShowNew] = useState(false);
  const [selected, setSelected] = useState<Ticket | null>(null);
  const [form, setForm] = useState({ category: "PAYMENT", subject: "", description: "", transactionId: "", priority: "NORMAL" });
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  async function createTicket() {
    if (!form.subject || form.description.length < 10) return toast.error(t("Enter a subject and at least 10 characters."));
    setBusy(true);
    try {
      const result = await api.post<{ reference: string }>("/api/support", {
        ...form,
        transactionId: form.transactionId || undefined,
      });
      toast.success(t("Ticket {reference} created", { reference: result.reference }));
      setForm({ category: "PAYMENT", subject: "", description: "", transactionId: "", priority: "NORMAL" });
      setShowNew(false);
      reload(true);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t("Could not create the ticket."));
    } finally {
      setBusy(false);
    }
  }

  async function sendReply() {
    if (!selected || !reply.trim()) return;
    setBusy(true);
    try {
      await api.post(`/api/support/${selected.id}`, { body: reply });
      setReply("");
      toast.success(t("Message sent"));
      const next = await api.get<SupportData>("/api/support");
      const updated = next.tickets.find((ticket) => ticket.id === selected.id) ?? null;
      setSelected(updated);
      reload(true);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t("Could not send the message."));
    } finally {
      setBusy(false);
    }
  }

  const openCount = data?.tickets.filter((ticket) => ["OPEN", "IN_PROGRESS"].includes(ticket.status)).length ?? 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("support.title")}
        subtitle={t("support.subtitle")}
        action={<Button size="sm" onClick={() => setShowNew((v) => !v)}><Plus className="h-3.5 w-3.5" /> {t("support.newTicket")}</Button>}
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label={t("Open tickets")} value={String(openCount)} hint={t("Awaiting a reply")} tone={openCount ? "amber" : "default"} />
        <StatCard label={t("Total tickets")} value={String(data?.tickets.length ?? 0)} hint={t("Your support history")} />
        <StatCard label={t("Support hours")} value="24 / 7" hint={t("Demo support centre")} />
      </div>

      {showNew && (
        <Card className="p-5">
          <CardHeader title={t("support.newTicket")} subtitle={t("Link a transaction when the problem is about a payment.")} />
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Field label={t("Category")}>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="h-11 w-full rounded-xl border border-white/10 bg-ink-2 px-3 text-sm text-white">
                {CATEGORIES.map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
              </select>
            </Field>
            <Field label={t("Priority")}>
              <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className="h-11 w-full rounded-xl border border-white/10 bg-ink-2 px-3 text-sm text-white">
                {["LOW", "NORMAL", "HIGH", "URGENT"].map((p) => <option key={p} value={p}>{t(p)}</option>)}
              </select>
            </Field>
            <Field label={t("Subject")} className="sm:col-span-2"><Input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder={t("Card payment failed")} /></Field>
            <Field label={t("Link a transaction (optional)")} className="sm:col-span-2">
              <select value={form.transactionId} onChange={(e) => setForm({ ...form, transactionId: e.target.value })} className="h-11 w-full rounded-xl border border-white/10 bg-ink-2 px-3 text-sm text-white">
                <option value="">{t("No transaction")}</option>
                {data?.transactions.map((tx) => <option key={tx.id} value={tx.id}>{tx.reference} · {tx.description} · {formatPKR(tx.amountMinor)}</option>)}
              </select>
            </Field>
            <Field label={t("Describe the problem")} className="sm:col-span-2"><Textarea rows={4} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder={t("Tell us what happened and what you expected.")} /></Field>
          </div>
          <div className="mt-4 flex gap-2">
            <Button onClick={createTicket} disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <LifeBuoy className="h-4 w-4" />} {t("Create ticket")}</Button>
            <Button variant="ghost" onClick={() => setShowNew(false)}>{t("common.cancel")}</Button>
          </div>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
        <Card>
          <CardHeader title={t("support.tickets")} subtitle={t("Newest first")} />
          {loading && !data ? (
            <div className="space-y-2 p-4">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton h-16 rounded-xl" />)}</div>
          ) : !data?.tickets.length ? (
            <EmptyState icon={<LifeBuoy className="h-5 w-5" />} title={t("No tickets yet")} description={t("Open a ticket when you need help.")} action={<Button size="sm" onClick={() => setShowNew(true)}>{t("support.newTicket")}</Button>} />
          ) : (
            <ul className="mt-3 divide-y divide-white/5">
              {data.tickets.map((ticket) => (
                <li key={ticket.id}>
                  <button onClick={() => setSelected(ticket)} className={`w-full px-5 py-3.5 text-left transition hover:bg-white/[0.03] ${selected?.id === ticket.id ? "bg-emerald/6" : ""}`}>
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[13px] font-medium text-white">{ticket.subject}</p>
                      <Badge tone={statusTone(ticket.status)}>{t(ticket.status)}</Badge>
                    </div>
                    <p className="mt-0.5 text-[11px] text-white/86">{ticket.reference} · {t(ticket.category)} · {formatDateTime(ticket.updatedAt)}</p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          {!selected ? (
            <EmptyState icon={<MessageSquare className="h-5 w-5" />} title={t("Select a ticket")} description={t("Open a ticket to read the conversation and reply.")} />
          ) : (
            <>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-white">{selected.subject}</h3>
                  <p className="text-[11px] text-white/86">{selected.reference} · {t(selected.category)} · {t(selected.priority)}</p>
                </div>
                <Badge tone={statusTone(selected.status)}>{t(selected.status)}</Badge>
              </div>
              {selected.resolutionNote && (
                <div className="mt-3 rounded-xl border border-emerald/20 bg-emerald/6 px-3 py-2 text-[11px] text-mint">{selected.resolutionNote}</div>
              )}
              <div className="mt-4 max-h-[360px] space-y-2 overflow-y-auto pr-1">
                {selected.messages.map((message) => (
                  <div key={message.id} className={`flex ${message.authorRole === "CUSTOMER" ? "justify-end" : "justify-start"}`}>
                    <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-[12px] leading-relaxed ${message.authorRole === "CUSTOMER" ? "rounded-br-sm bg-emerald text-white" : "rounded-bl-sm border border-white/8 bg-white/5 text-white/96"}`}>
                      {message.body}
                      <p className={`mt-1 text-[9px] ${message.authorRole === "CUSTOMER" ? "text-white/91" : "text-white/84"}`}>{formatDateTime(message.createdAt)}</p>
                    </div>
                  </div>
                ))}
              </div>
              {["OPEN", "IN_PROGRESS"].includes(selected.status) ? (
                <div className="mt-3 flex gap-2">
                  <Input value={reply} onChange={(e) => setReply(e.target.value)} placeholder={t("Write a reply")} />
                  <Button size="icon" onClick={sendReply} disabled={busy} aria-label={t("Send reply")}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}</Button>
                </div>
              ) : (
                <p className="mt-3 text-[11px] text-white/85">{t("This ticket is {status}. Open a new ticket if you need more help.", { status: t(selected.status) })}</p>
              )}
            </>
          )}
        </Card>
      </div>

      <Card>
        <CardHeader title={t("Help centre")} subtitle={t("Quick answers before you open a ticket.")} />
        <div className="mt-3 divide-y divide-white/5">
          {FAQS.map(([q, a], i) => (
            <div key={q}>
              <button onClick={() => setOpenFaq(openFaq === i ? null : i)} className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left">
                <span className="text-[12px] font-medium text-white">{t(q)}</span>
                <ChevronDown className={`h-4 w-4 shrink-0 text-white/85 transition ${openFaq === i ? "rotate-180" : ""}`} />
              </button>
              {openFaq === i && <p className="px-5 pb-3 text-[11px] leading-relaxed text-white/88">{t(a)}</p>}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
