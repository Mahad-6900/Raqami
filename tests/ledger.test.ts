/**
 * Ledger integrity test against the seeded demo database.
 * Every journal entry must balance and the trial balance must be flat.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

describe("Double-entry ledger integrity", () => {
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("has at least one journal entry", async () => {
    const count = await prisma.journalEntry.count();
    expect(count).toBeGreaterThan(0);
  });

  it("every journal entry balances to zero", async () => {
    const entries = await prisma.journalEntry.findMany({ include: { lines: true } });
    const unbalanced = entries.filter((entry) => {
      const debit = entry.lines.reduce((s, l) => s + l.debitMinor, 0n);
      const credit = entry.lines.reduce((s, l) => s + l.creditMinor, 0n);
      return debit !== credit || entry.lines.length < 2;
    });
    expect(unbalanced.map((e) => e.id)).toEqual([]);
  });

  it("trial balance is flat across all lines", async () => {
    const lines = await prisma.journalLine.findMany();
    const debit = lines.reduce((s, l) => s + l.debitMinor, 0n);
    const credit = lines.reduce((s, l) => s + l.creditMinor, 0n);
    expect(debit).toBe(credit);
  });

  it("customer wallet balances match the deposit liability ledger", async () => {
    const wallets = await prisma.wallet.findMany({
      include: { ledgerAccount: { include: { lines: true } } },
    });
    for (const wallet of wallets) {
      if (!wallet.ledgerAccount) continue;
      const liability = wallet.ledgerAccount.lines.reduce(
        (s, l) => s + l.creditMinor - l.debitMinor,
        0n
      );
      expect(liability).toBe(wallet.balanceMinor);
    }
  });

  it("has no completed transaction without a journal entry", async () => {
    const missing = await prisma.transaction.findMany({
      where: { status: "COMPLETED", journalEntry: { is: null } },
      select: { reference: true },
    });
    expect(missing).toEqual([]);
  });
});
