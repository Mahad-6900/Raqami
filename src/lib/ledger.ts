import type { Prisma, PrismaClient } from "@prisma/client";

type Tx = Prisma.TransactionClient | PrismaClient;

export const LEDGER = {
  BANK_SETTLEMENT: "1000",
  CARD_CLEARING: "1100",
  REFUND_CLEARING: "1200",
  CASH_SETTLEMENT: "1300",
  MERCHANT_SETTLEMENT: "1400",
  BILL_CLEARING: "2100",
  FEE_INCOME: "4000",
  INTEREST_EXPENSE: "5000",
  REWARDS_EXPENSE: "5100",
} as const;

export function walletLedgerCode(accountNumber: string) {
  return `2000:${accountNumber}`;
}

const CHART = [
  { code: LEDGER.BANK_SETTLEMENT, name: "Bank settlement / nostro", type: "ASSET" },
  { code: LEDGER.CARD_CLEARING, name: "Card clearing", type: "ASSET" },
  { code: LEDGER.REFUND_CLEARING, name: "Refund clearing", type: "ASSET" },
  { code: LEDGER.CASH_SETTLEMENT, name: "Agent cash settlement", type: "ASSET" },
  { code: LEDGER.MERCHANT_SETTLEMENT, name: "Merchant settlement", type: "ASSET" },
  { code: LEDGER.BILL_CLEARING, name: "Biller payable", type: "LIABILITY" },
  { code: LEDGER.FEE_INCOME, name: "Fee income", type: "INCOME" },
  { code: LEDGER.INTEREST_EXPENSE, name: "Interest expense", type: "EXPENSE" },
  { code: LEDGER.REWARDS_EXPENSE, name: "Rewards and cashback expense", type: "EXPENSE" },
];

export async function ensureChartOfAccounts(db: Tx) {
  for (const account of CHART) {
    await db.ledgerAccount.upsert({
      where: { code: account.code },
      update: { name: account.name, type: account.type },
      create: account,
    });
  }
}

export async function ensureLedgerAccount(
  db: Tx,
  input: { code: string; name: string; type: string }
) {
  const existing = await db.ledgerAccount.findUnique({ where: { code: input.code } });
  if (existing) return existing;
  return db.ledgerAccount.create({ data: input });
}

export async function ensureWalletLedgerAccount(db: Tx, walletId: string, accountNumber: string) {
  const code = walletLedgerCode(accountNumber);
  const existing = await db.ledgerAccount.findUnique({ where: { code } });
  if (existing) return existing;
  return db.ledgerAccount.create({
    data: {
      code,
      name: `Customer deposit ${accountNumber}`,
      type: "LIABILITY",
      walletId,
    },
  });
}

export type PostingLine = { code: string; debit: bigint; credit: bigint };

/**
 * Post a balanced journal entry. Every money movement in RAQAMI goes through
 * this function so balances can always be reconciled against the ledger.
 */
export async function postJournal(
  db: Tx,
  input: { transactionId: string; description: string; lines: PostingLine[] }
) {
  const lines = input.lines.filter((l) => l.debit > 0n || l.credit > 0n);
  const debit = lines.reduce((sum, l) => sum + l.debit, 0n);
  const credit = lines.reduce((sum, l) => sum + l.credit, 0n);
  if (debit !== credit) {
    throw new Error(`Unbalanced journal entry: debit ${debit} !== credit ${credit}`);
  }
  if (lines.length < 2) throw new Error("A journal entry needs at least two lines.");

  const accounts = await db.ledgerAccount.findMany({
    where: { code: { in: lines.map((l) => l.code) } },
    select: { id: true, code: true },
  });
  const byCode = new Map(accounts.map((a) => [a.code, a.id]));

  const entry = await db.journalEntry.create({
    data: {
      transactionId: input.transactionId,
      description: input.description,
      lines: {
        create: lines.map((line) => {
          const ledgerAccountId = byCode.get(line.code);
          if (!ledgerAccountId) throw new Error(`Unknown ledger account ${line.code}`);
          return {
            ledgerAccountId,
            debitMinor: line.debit,
            creditMinor: line.credit,
          };
        }),
      },
    },
  });
  return entry;
}

/** debit/credit helpers that read nicely at the call site. */
export const dr = (code: string, amount: bigint): PostingLine => ({ code, debit: amount, credit: 0n });
export const cr = (code: string, amount: bigint): PostingLine => ({ code, debit: 0n, credit: amount });

export async function ledgerBalance(db: Tx, code: string) {
  const account = await db.ledgerAccount.findUnique({
    where: { code },
    include: { lines: true },
  });
  if (!account) return 0n;
  return account.lines.reduce((sum, l) => sum + l.debitMinor - l.creditMinor, 0n);
}

/** Trial balance: total debits must equal total credits. */
export async function trialBalance(db: Tx) {
  const lines = await db.journalLine.findMany();
  const debit = lines.reduce((s, l) => s + l.debitMinor, 0n);
  const credit = lines.reduce((s, l) => s + l.creditMinor, 0n);
  return { debit, credit, balanced: debit === credit, entries: lines.length };
}
