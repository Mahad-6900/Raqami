import { prisma } from "@/lib/prisma";
import { reference } from "@/lib/utils";
import { trialBalance } from "@/lib/ledger";

/**
 * Ledger and wallet reconciliation.
 *
 * Compares wallet balances with their liability ledger accounts, checks every
 * journal entry for balance, and looks for movements that have no journal,
 * stale pending deposits and failed provider webhooks.
 */
export type ReconciliationItem = {
  check: string;
  severity: "INFO" | "WARNING" | "ERROR";
  ok: boolean;
  detail: string;
  entityId?: string;
  reference?: string;
};

export type ReconciliationReport = {
  periodStart: string;
  periodEnd: string;
  status: "BALANCED" | "MISMATCH";
  checked: number;
  mismatches: number;
  items: ReconciliationItem[];
};

const STALE_DEPOSIT_MS = 24 * 60 * 60 * 1000;

export async function buildReconciliationReport(input?: {
  periodStart?: Date;
  periodEnd?: Date;
}): Promise<ReconciliationReport> {
  const periodEnd = input?.periodEnd ?? new Date();
  const periodStart = input?.periodStart ?? new Date(periodEnd.getTime() - 24 * 60 * 60 * 1000);
  const items: ReconciliationItem[] = [];
  let checked = 0;

  const wallets = await prisma.wallet.findMany({
    include: { ledgerAccount: { include: { lines: true } } },
  });
  checked += wallets.length;

  for (const wallet of wallets) {
    if (!wallet.ledgerAccount) {
      items.push({
        check: "WALLET_LEDGER_ACCOUNT",
        severity: "ERROR",
        ok: false,
        detail: `Wallet ${wallet.accountNumber} has no liability ledger account.`,
        entityId: wallet.id,
      });
      continue;
    }
    const liability = wallet.ledgerAccount.lines.reduce(
      (sum, line) => sum + line.creditMinor - line.debitMinor,
      0n
    );
    if (liability !== wallet.balanceMinor) {
      items.push({
        check: "WALLET_BALANCE",
        severity: "ERROR",
        ok: false,
        detail: `Wallet ${wallet.accountNumber} balance ${wallet.balanceMinor} does not match ledger ${liability}.`,
        entityId: wallet.id,
      });
    }
  }

  const entries = await prisma.journalEntry.findMany({ include: { lines: true } });
  checked += entries.length;
  for (const entry of entries) {
    const debit = entry.lines.reduce((s, l) => s + l.debitMinor, 0n);
    const credit = entry.lines.reduce((s, l) => s + l.creditMinor, 0n);
    if (debit !== credit || entry.lines.length < 2) {
      items.push({
        check: "JOURNAL_BALANCE",
        severity: "ERROR",
        ok: false,
        detail: `Journal entry ${entry.id} is unbalanced (debit ${debit}, credit ${credit}).`,
        entityId: entry.id,
      });
    }
  }

  const trial = await trialBalance(prisma);
  if (!trial.balanced) {
    items.push({
      check: "TRIAL_BALANCE",
      severity: "ERROR",
      ok: false,
      detail: `Trial balance is not flat: debit ${trial.debit}, credit ${trial.credit}.`,
    });
  }

  // Completed debits must always have a journal entry. Received wallet credits
  // are posted inside the sender's journal, so only debits are checked.
  const unposted = await prisma.transaction.findMany({
    where: { status: "COMPLETED", direction: "DEBIT", journalEntry: { is: null } },
    select: { id: true, reference: true, type: true },
  });
  checked += unposted.length;
  for (const tx of unposted) {
    items.push({
      check: "MISSING_JOURNAL",
      severity: "ERROR",
      ok: false,
      detail: `${tx.type} ${tx.reference} is completed but has no journal entry.`,
      entityId: tx.id,
      reference: tx.reference,
    });
  }

  const staleDeposits = await prisma.transaction.findMany({
    where: {
      status: "PENDING",
      type: "DEPOSIT",
      createdAt: { lt: new Date(periodEnd.getTime() - STALE_DEPOSIT_MS) },
    },
    select: { id: true, reference: true, amountMinor: true, createdAt: true },
  });
  checked += staleDeposits.length;
  for (const deposit of staleDeposits) {
    items.push({
      check: "STALE_PENDING_DEPOSIT",
      severity: "WARNING",
      ok: false,
      detail: `Deposit ${deposit.reference} is still pending after 24 hours. Provider confirmation is missing.`,
      entityId: deposit.id,
      reference: deposit.reference,
    });
  }

  const failedWebhooks = await prisma.webhookEvent.findMany({
    where: { status: "FAILED" },
    select: { id: true, externalId: true, eventType: true, lastError: true },
  });
  checked += failedWebhooks.length;
  for (const hook of failedWebhooks) {
    items.push({
      check: "WEBHOOK_FAILED",
      severity: "ERROR",
      ok: false,
      detail: `Webhook ${hook.externalId} (${hook.eventType}) failed: ${hook.lastError ?? "unknown error"}.`,
      entityId: hook.id,
      reference: hook.externalId,
    });
  }

  const refunds = await prisma.refund.findMany({
    where: { status: "COMPLETED" },
    select: { transactionId: true, amountMinor: true },
  });
  const refundTotals = new Map<string, bigint>();
  for (const refund of refunds) {
    refundTotals.set(
      refund.transactionId,
      (refundTotals.get(refund.transactionId) ?? 0n) + refund.amountMinor
    );
  }
  const refundedIds = [...refundTotals.keys()];
  const originals = await prisma.transaction.findMany({
    where: { id: { in: refundedIds } },
    select: { id: true, reference: true, amountMinor: true },
  });
  checked += originals.length;
  for (const tx of originals) {
    const total = refundTotals.get(tx.id) ?? 0n;
    if (total > tx.amountMinor) {
      items.push({
        check: "OVER_REFUND",
        severity: "ERROR",
        ok: false,
        detail: `Transaction ${tx.reference} was refunded ${total} against an amount of ${tx.amountMinor}.`,
        entityId: tx.id,
        reference: tx.reference,
      });
    }
  }

  const mismatches = items.filter((i) => !i.ok).length;
  return {
    periodStart: periodStart.toISOString(),
    periodEnd: periodEnd.toISOString(),
    status: mismatches ? "MISMATCH" : "BALANCED",
    checked,
    mismatches,
    items,
  };
}

export async function runReconciliation(input: {
  createdBy: string;
  periodStart?: Date;
  periodEnd?: Date;
}) {
  const report = await buildReconciliationReport({
    periodStart: input.periodStart,
    periodEnd: input.periodEnd,
  });
  return prisma.reconciliationRun.create({
    data: {
      reference: reference("REC"),
      periodStart: new Date(report.periodStart),
      periodEnd: new Date(report.periodEnd),
      status: report.status,
      checked: report.checked,
      mismatches: report.mismatches,
      report: JSON.stringify(report),
      createdBy: input.createdBy,
    },
  });
}

export function parseReport(raw: string): ReconciliationReport {
  try {
    return JSON.parse(raw) as ReconciliationReport;
  } catch {
    return {
      periodStart: new Date(0).toISOString(),
      periodEnd: new Date(0).toISOString(),
      status: "MISMATCH",
      checked: 0,
      mismatches: 1,
      items: [{ check: "REPORT", severity: "ERROR", ok: false, detail: "Stored report is unreadable." }],
    };
  }
}
