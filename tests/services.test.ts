/**
 * Integration tests for the QR, savings and agent cash workflows. They use the
 * local SQLite database and remove every record they create.
 */
import { PrismaClient } from "@prisma/client";
import { creditWallet } from "@/lib/banking";
import { hashPin } from "@/lib/crypto";
import { trialBalance } from "@/lib/ledger";
import { confirmCashRequest, contributeToSavings, createCashRequest, createSavingsGoal, payQr, withdrawFromSavings } from "@/lib/services";

const prisma = new PrismaClient();
const suffix = Date.now().toString(36);
const createdUsers: string[] = [];
const createdAgents: string[] = [];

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
          accountNumber: `0188${Math.floor(10000000 + Math.random() * 89999999)}`,
          iban: `PK00RAQM${Math.floor(1000000000 + Math.random() * 8999999999)}`,
        },
      },
    },
    include: { wallet: true },
  });
  createdUsers.push(user.id);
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

async function cleanup() {
  for (const id of createdUsers) {
    await prisma.qrPayment.deleteMany({ where: { OR: [{ payerId: id }, { payeeId: id }] } });
    await prisma.qrRequest.deleteMany({ where: { userId: id } });
    await prisma.savingsContribution.deleteMany({ where: { userId: id } });
    await prisma.savingsGoal.deleteMany({ where: { userId: id } });
    await prisma.cashRequest.deleteMany({ where: { customerId: id } });
    await prisma.rewardTransaction.deleteMany({ where: { userId: id } });
    await prisma.rewardAccount.deleteMany({ where: { userId: id } });
    await prisma.transaction.deleteMany({ where: { userId: id } });
    await prisma.ledgerAccount.deleteMany({ where: { wallet: { userId: id } } });
    await prisma.wallet.deleteMany({ where: { userId: id } });
    await prisma.user.delete({ where: { id } }).catch(() => undefined);
  }
  for (const id of createdAgents) {
    await prisma.agent.delete({ where: { id } }).catch(() => undefined);
  }
  for (const id of createdAgents) {
    await prisma.user.delete({ where: { id } }).catch(() => undefined);
  }
}

afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

describe("new banking services", () => {
  it("pays a QR code with a balanced ledger entry", async () => {
    const payer = await makeCustomer("QrPayer", 10_000n);
    const payee = await makeCustomer("QrPayee", 0n);

    const result = await payQr({
      payerId: payer.user.id,
      code: payee.wallet.accountNumber,
      amountMinor: 3_000n,
      pin: "1234",
      idempotencyKey: `qr-${suffix}`,
      note: "Integration QR",
    });
    expect(result.status).toBe("COMPLETED");

    const payeeWallet = await prisma.wallet.findUniqueOrThrow({ where: { id: payee.wallet.id } });
    expect(payeeWallet.balanceMinor).toBe(3_000n);

    const trial = await trialBalance(prisma);
    expect(trial.balanced).toBe(true);

    const replay = await payQr({
      payerId: payer.user.id,
      code: payee.wallet.accountNumber,
      amountMinor: 3_000n,
      pin: "1234",
      idempotencyKey: `qr-${suffix}`,
    });
    expect(replay.idempotentReplay).toBe(true);
  });

  it("moves money into and out of a savings goal", async () => {
    const customer = await makeCustomer("Saver", 50_000n);
    const goal = await createSavingsGoal({
      userId: customer.user.id,
      name: "Test goal",
      targetMinor: 100_000n,
    });

    await contributeToSavings({
      userId: customer.user.id,
      goalId: goal.id,
      amountMinor: 20_000n,
      pin: "1234",
      idempotencyKey: `sav-in-${suffix}`,
    });
    let stored = await prisma.savingsGoal.findUniqueOrThrow({ where: { id: goal.id } });
    expect(stored.balanceMinor).toBe(20_000n);

    await withdrawFromSavings({
      userId: customer.user.id,
      goalId: goal.id,
      amountMinor: 10_000n,
      pin: "1234",
    });
    stored = await prisma.savingsGoal.findUniqueOrThrow({ where: { id: goal.id } });
    expect(stored.balanceMinor).toBe(10_000n);

    const trial = await trialBalance(prisma);
    expect(trial.balanced).toBe(true);
  });

  it("holds a cash withdrawal and settles it through an agent", async () => {
    const customer = await makeCustomer("CashCustomer", 50_000n);
    const agentUser = await prisma.user.create({
      data: {
        email: `agent-${suffix}@test.raqami.pk`,
        passwordHash: "scrypt$test$test",
        fullName: "Test Agent",
        role: "AGENT",
        pinHash: hashPin("1234"),
        emailVerified: true,
      },
    });
    const agent = await prisma.agent.create({
      data: {
        userId: agentUser.id,
        agentCode: `AG-${suffix.toUpperCase()}`,
        businessName: "Test Agent Cash",
        city: "Karachi",
        status: "ACTIVE",
        cashBalanceMinor: 100_000n,
      },
    });
    createdAgents.push(agent.id);

    const request = await createCashRequest({
      userId: customer.user.id,
      type: "WITHDRAWAL",
      amountMinor: 20_000n,
      pin: "1234",
      idempotencyKey: `cash-${suffix}`,
    });

    let wallet = await prisma.wallet.findUniqueOrThrow({ where: { id: customer.wallet.id } });
    expect(wallet.heldMinor).toBe(20_000n);

    const result = await confirmCashRequest({ agentUserId: agentUser.id, requestId: request.id });
    expect(result.status).toBe("CONFIRMED");

    wallet = await prisma.wallet.findUniqueOrThrow({ where: { id: customer.wallet.id } });
    expect(wallet.heldMinor).toBe(0n);
    expect(wallet.balanceMinor).toBe(30_000n);

    const trial = await trialBalance(prisma);
    expect(trial.balanced).toBe(true);
  });
});
