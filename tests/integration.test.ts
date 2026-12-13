/**
 * Integration tests for the financial workflows. They run against the local
 * SQLite database, create their own customer and clean up afterwards.
 */
import { PrismaClient } from "@prisma/client";
import { creditWallet, executeTransfer } from "@/lib/banking";
import { refundTransaction } from "@/lib/refunds";
import { assertWithinLimits } from "@/lib/limits";
import { evaluateTransactionRisk } from "@/lib/risk";
import { buildReconciliationReport } from "@/lib/reconciliation";
import { trialBalance } from "@/lib/ledger";
import { hashPin } from "@/lib/crypto";

const prisma = new PrismaClient();
const suffix = Date.now().toString(36);
let userId = "";
let walletId = "";

async function makeCustomer(name: string, balanceMinor: bigint) {
  const user = await prisma.user.create({
    data: {
      email: `${name.toLowerCase()}-${suffix}@test.raqami.pk`,
      passwordHash: "scrypt$test$test",
      fullName: `Test ${name}`,
      phone: "03000000000",
      role: "CUSTOMER",
      pinHash: hashPin("1234"),
      emailVerified: true,
      wallet: {
        create: {
          accountNumber: `0199${Math.floor(10000000 + Math.random() * 89999999)}`,
          iban: `PK00RAQM${Math.floor(1000000000 + Math.random() * 8999999999)}`,
        },
      },
    },
    include: { wallet: true },
  });
  const wallet = user.wallet!;
  await prisma.ledgerAccount.create({
    data: {
      code: `2000:${wallet.accountNumber}`,
      name: `Customer deposit ${wallet.accountNumber}`,
      type: "LIABILITY",
      walletId: wallet.id,
    },
  });
  if (balanceMinor > 0n) {
    await creditWallet({
      userId: user.id,
      amountMinor: balanceMinor,
      description: "Test opening balance",
      channel: "ADMIN",
    });
  }
  return { user, wallet };
}

async function removeCustomer(id: string) {
  await prisma.refund.deleteMany({ where: { userId: id } });
  await prisma.riskFlag.deleteMany({ where: { userId: id } });
  await prisma.transactionLimit.deleteMany({ where: { userId: id } });
  await prisma.transaction.deleteMany({ where: { userId: id } });
  await prisma.ledgerAccount.deleteMany({ where: { wallet: { userId: id } } });
  await prisma.wallet.deleteMany({ where: { userId: id } });
  await prisma.user.delete({ where: { id } }).catch(() => undefined);
}

describe("financial workflows", () => {
  beforeAll(async () => {
    const created = await makeCustomer("Sender", 10_000n);
    userId = created.user.id;
    walletId = created.wallet.id;
  });

  afterAll(async () => {
    if (userId) await removeCustomer(userId);
    await prisma.auditLog.deleteMany({ where: { actorEmail: "system@test" } });
    await prisma.$disconnect();
  });

  it("requires a correct PIN and rejects a duplicate idempotency key", async () => {
    await expect(
      executeTransfer({
        userId,
        amountMinor: 5_000n,
        pin: "0000",
        purpose: "Test",
        idempotencyKey: `bad-pin-${suffix}`,
        channel: "BANK",
        bankCode: "HBL",
        accountNumber: "0123456789",
        accountTitle: "Test Receiver",
      })
    ).rejects.toThrow(/PIN/i);

    const key = `idem-${suffix}`;
    const first = await executeTransfer({
      userId,
      amountMinor: 5_000n,
      pin: "1234",
      purpose: "Test transfer",
      idempotencyKey: key,
      channel: "BANK",
      bankCode: "HBL",
      accountNumber: "0123456789",
      accountTitle: "Test Receiver",
    });
    const replay = await executeTransfer({
      userId,
      amountMinor: 5_000n,
      pin: "1234",
      purpose: "Test transfer",
      idempotencyKey: key,
      channel: "BANK",
      bankCode: "HBL",
      accountNumber: "0123456789",
      accountTitle: "Test Receiver",
    });

    expect(first.idempotentReplay).toBe(false);
    expect(replay.idempotentReplay).toBe(true);
    expect(replay.reference).toBe(first.reference);
    const rows = await prisma.transaction.count({ where: { idempotencyKey: key } });
    expect(rows).toBe(1);
  });

  it("prevents double spending when two transfers race", async () => {
    const racer = await makeCustomer("Racer", 5_000n);
    const result = await Promise.allSettled([
      executeTransfer({
        userId: racer.user.id,
        amountMinor: 2_000n,
        pin: "1234",
        purpose: "Race one",
        idempotencyKey: `race-a-${suffix}`,
        channel: "BANK",
        bankCode: "HBL",
        accountNumber: "0123456789",
        accountTitle: "Race",
      }),
      executeTransfer({
        userId: racer.user.id,
        amountMinor: 2_000n,
        pin: "1234",
        purpose: "Race two",
        idempotencyKey: `race-b-${suffix}`,
        channel: "BANK",
        bankCode: "HBL",
        accountNumber: "0123456789",
        accountTitle: "Race",
      }),
    ]);

    const wallet = await prisma.wallet.findUniqueOrThrow({ where: { id: racer.wallet.id } });
    // Starting 100.00, one transfer debits 20.00 + 25.00 fee = 45.00.
    expect(wallet.availableMinor >= 0n).toBe(true);
    expect(result.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(result.filter((r) => r.status === "rejected")).toHaveLength(1);
    await removeCustomer(racer.user.id);
  });

  it("refunds fully to the wallet with a balanced journal", async () => {
    const refundCustomer = await makeCustomer("Refund", 10_000n);
    const transfer = await executeTransfer({
      userId: refundCustomer.user.id,
      amountMinor: 5_000n,
      pin: "1234",
      purpose: "Refund source",
      idempotencyKey: `refund-src-${suffix}`,
      channel: "BANK",
      bankCode: "HBL",
      accountNumber: "0123456789",
      accountTitle: "Refund Receiver",
    });
    const original = await prisma.transaction.findUnique({ where: { reference: transfer.reference } });
    expect(original).not.toBeNull();

    const refund = await refundTransaction({
      transactionReference: original!.reference,
      reason: "Integration test refund",
      adminId: null,
      adminEmail: "system@test",
      idempotencyKey: `refund-${suffix}`,
    });

    expect(refund.status).toBe("COMPLETED");
    expect(refund.amountMinor).toBe(original!.amountMinor.toString());

    const updated = await prisma.transaction.findUniqueOrThrow({ where: { id: original!.id } });
    expect(updated.status).toBe("REFUNDED");

    const duplicate = await refundTransaction({
      transactionReference: original!.reference,
      reason: "Integration test refund",
      adminId: null,
      adminEmail: "system@test",
      idempotencyKey: `refund-${suffix}`,
    });
    expect(duplicate.idempotentReplay).toBe(true);

    const trial = await trialBalance(prisma);
    expect(trial.balanced).toBe(true);
    await removeCustomer(refundCustomer.user.id);
  });

  it("enforces a configured daily limit", async () => {
    const created = await makeCustomer("Limits", 0n);
    await prisma.transactionLimit.create({
      data: {
        userId: created.user.id,
        channel: "BANK",
        dailyMinor: 5_000n,
        weeklyMinor: 20_000n,
        monthlyMinor: 50_000n,
      },
    });

    await expect(assertWithinLimits(created.user.id, "BANK", 4_000n)).resolves.toBeUndefined();
    await expect(assertWithinLimits(created.user.id, "BANK", 6_000n)).rejects.toThrow(/limit/i);

    await removeCustomer(created.user.id);
  });

  it("raises risk flags for a high value movement on a new account", async () => {
    const flags = await evaluateTransactionRisk({
      transactionId: `risk-${suffix}`,
      reference: `RISK-${suffix}`,
      userId,
      amountMinor: 25_000_000n,
    });
    expect(flags).toContain("HIGH_AMOUNT");
    expect(flags).toContain("NEW_ACCOUNT_HIGH_VALUE");

    const stored = await prisma.riskFlag.findMany({ where: { userId } });
    expect(stored.length).toBeGreaterThanOrEqual(2);
  });

  it("reconciles wallets with the ledger without balance mismatches", async () => {
    const report = await buildReconciliationReport();
    expect(report.checked).toBeGreaterThan(0);
    expect(report.items.filter((item) => item.check === "WALLET_BALANCE")).toEqual([]);
    expect(report.items.filter((item) => item.check === "JOURNAL_BALANCE")).toEqual([]);
    expect(report.items.filter((item) => item.check === "TRIAL_BALANCE")).toEqual([]);
  });
});
