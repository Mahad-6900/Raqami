import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/auth";
import { verifyPinOrThrow } from "@/lib/pin";
import {
  cr,
  dr,
  ensureChartOfAccounts,
  ensureLedgerAccount,
  LEDGER,
  postJournal,
  walletLedgerCode,
} from "@/lib/ledger";
import { findBank, BILLERS } from "@/lib/banks";
import { reference, toMinor } from "@/lib/utils";

const QR_FEE = 0n;
const CASH_FEE = 0n;

type Tx = Prisma.TransactionClient;

async function notify(
  tx: Tx,
  userId: string,
  type: string,
  title: string,
  body: string
) {
  await tx.notification.create({ data: { userId, type, title, body } });
}

/* ------------------------------- QR pay -------------------------------- */

function parseQrPayload(raw: string): { to: string; name?: string; amount?: string } {
  const code = raw.trim();
  if (code.startsWith("raqami://") || code.startsWith("https://")) {
    try {
      const url = new URL(code);
      const to = url.searchParams.get("to");
      if (to) {
        return {
          to,
          name: url.searchParams.get("name") ?? undefined,
          amount: url.searchParams.get("amount") ?? undefined,
        };
      }
    } catch {
      /* fall through to plain code */
    }
  }
  return { to: code };
}

export type QrPayInput = {
  payerId: string;
  code: string;
  amountMinor?: bigint;
  pin: string;
  idempotencyKey: string;
  note?: string;
};

export async function payQr(input: QrPayInput) {
  if (!input.idempotencyKey || input.idempotencyKey.length < 8) {
    throw new HttpError(400, "A valid idempotency key is required.");
  }
  const replay = await prisma.qrPayment.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
  if (replay) {
    return { reference: replay.reference, status: replay.status, idempotentReplay: true };
  }

  const parsed = parseQrPayload(input.code);
  if (!parsed.to) throw new HttpError(400, "Enter or scan a QR code.");

  let payeeId: string | null = null;
  let merchantId: string | null = null;
  let merchantName: string | null = null;
  let request: Awaited<ReturnType<typeof prisma.qrRequest.findUnique>> = null;
  let amountMinor = input.amountMinor ?? 0n;

  if (parsed.to.startsWith("QREQ-")) {
    request = await prisma.qrRequest.findUnique({ where: { code: parsed.to } });
    if (!request) throw new HttpError(404, "This payment request was not found.");
    if (request.status !== "OPEN") throw new HttpError(400, "This payment request is no longer open.");
    if (request.expiresAt < new Date()) throw new HttpError(400, "This payment request expired.");
    payeeId = request.userId;
    if (request.amountMinor) amountMinor = request.amountMinor;
    if (!amountMinor) amountMinor = 0n;
  } else if (parsed.to.startsWith("MER-")) {
    const merchant = await prisma.merchant.findUnique({ where: { qrCode: parsed.to } });
    if (!merchant) throw new HttpError(404, "Merchant QR code not found.");
    if (merchant.status !== "ACTIVE") throw new HttpError(400, "This merchant is not active.");
    merchantId = merchant.id;
    payeeId = merchant.userId;
    merchantName = merchant.businessName;
  } else {
    const account = parsed.to.replace(/\s/g, "");
    const wallet = await prisma.wallet.findFirst({ where: { accountNumber: account, status: "ACTIVE" } });
    if (!wallet) throw new HttpError(404, "No RAQAMI wallet matches this QR code.");
    payeeId = wallet.userId;
  }

  if (parsed.amount && (!input.amountMinor || input.amountMinor === 0n)) {
    amountMinor = toMinor(Number(parsed.amount));
  }
  if (amountMinor <= 0n) throw new HttpError(400, "Enter the amount to pay.");
  if (amountMinor > 50_000_000n) throw new HttpError(400, "The maximum QR payment is PKR 500,000.00.");
  if (!payeeId) throw new HttpError(400, "The QR code has no valid receiver.");
  if (payeeId === input.payerId) throw new HttpError(400, "You cannot pay your own QR code.");

  await verifyPinOrThrow(input.payerId, input.pin);

  const [payerWallet, payeeWallet, payeeUser] = await Promise.all([
    prisma.wallet.findUnique({ where: { userId: input.payerId } }),
    prisma.wallet.findUnique({ where: { userId: payeeId } }),
    prisma.user.findUnique({ where: { id: payeeId }, select: { fullName: true } }),
  ]);
  if (!payerWallet) throw new HttpError(404, "Your wallet was not found.");
  if (!payeeWallet) throw new HttpError(404, "The receiver wallet is not active.");
  if (payerWallet.availableMinor < amountMinor + QR_FEE) {
    throw new HttpError(400, "Insufficient balance for this QR payment.");
  }

  const txRef = reference("QR");

  const result = await prisma.$transaction(async (tx) => {
    const debited = await tx.wallet.updateMany({
      where: { id: payerWallet.id, availableMinor: { gte: amountMinor + QR_FEE } },
      data: {
        balanceMinor: { decrement: amountMinor + QR_FEE },
        availableMinor: { decrement: amountMinor + QR_FEE },
      },
    });
    if (debited.count === 0) throw new HttpError(400, "Insufficient balance.");

    await tx.wallet.update({
      where: { id: payeeWallet.id },
      data: { balanceMinor: { increment: amountMinor }, availableMinor: { increment: amountMinor } },
    });

    const transaction = await tx.transaction.create({
      data: {
        reference: txRef,
        userId: input.payerId,
        type: "QR",
        direction: "DEBIT",
        status: "COMPLETED",
        amountMinor,
        feeMinor: QR_FEE,
        channel: "WALLET",
        counterpartyName: merchantName ?? payeeUser?.fullName ?? "RAQAMI QR",
        counterpartyAccount: parsed.to,
        counterpartyBank: merchantId ? "Merchant QR" : "RAQAMI QR",
        description: input.note || `QR payment to ${merchantName ?? payeeUser?.fullName ?? "RAQAMI"}`,
        idempotencyKey: input.idempotencyKey,
        completedAt: new Date(),
        metadata: JSON.stringify({ mode: "INTERNAL_QR", code: parsed.to, merchant: merchantId ?? null }),
      },
    });

    await ensureChartOfAccounts(tx);
    await ensureLedgerAccount(tx, {
      code: walletLedgerCode(payeeWallet.accountNumber),
      name: `Customer deposit ${payeeWallet.accountNumber}`,
      type: "LIABILITY",
    });
    await postJournal(tx, {
      transactionId: transaction.id,
      description: `QR payment ${txRef}`,
      lines: [
        dr(walletLedgerCode(payerWallet.accountNumber), amountMinor),
        cr(walletLedgerCode(payeeWallet.accountNumber), amountMinor),
      ],
    });

    await tx.qrPayment.create({
      data: {
        reference: txRef,
        code: parsed.to,
        payerId: input.payerId,
        payeeId,
        merchantId,
        amountMinor,
        feeMinor: QR_FEE,
        status: "COMPLETED",
        note: input.note ?? null,
        idempotencyKey: input.idempotencyKey,
      },
    });

    if (request) {
      await tx.qrRequest.update({ where: { id: request.id }, data: { status: "PAID" } });
    }

    await notify(tx, input.payerId, "PAYMENT", "QR payment complete", `PKR ${Number(amountMinor) / 100} paid via QR. Ref ${txRef}.`);
    await notify(tx, payeeId, "PAYMENT", "QR payment received", `PKR ${Number(amountMinor) / 100} received via QR. Ref ${txRef}.`);
    return transaction;
  });

  return {
    reference: result.reference,
    status: result.status,
    amountMinor: result.amountMinor.toString(),
    counterparty: result.counterpartyName,
    createdAt: result.createdAt.toISOString(),
    idempotentReplay: false,
  };
}

/* --------------------------- Cash requests ----------------------------- */

function randomCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export async function createCashRequest(input: {
  userId: string;
  type: "DEPOSIT" | "WITHDRAWAL";
  amountMinor: bigint;
  pin?: string;
  agentId?: string;
  idempotencyKey: string;
}) {
  if (!input.idempotencyKey || input.idempotencyKey.length < 8) {
    throw new HttpError(400, "A valid idempotency key is required.");
  }
  const replay = await prisma.cashRequest.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
  if (replay) {
    return {
      id: replay.id,
      reference: replay.reference,
      status: replay.status,
      code: replay.code,
      idempotentReplay: true,
    };
  }
  if (input.amountMinor < 10_000n) throw new HttpError(400, "The minimum cash request is PKR 100.00.");
  if (input.amountMinor > 5_000_000n) throw new HttpError(400, "The maximum cash request is PKR 50,000.00.");

  if (input.agentId) {
    const agent = await prisma.agent.findUnique({ where: { id: input.agentId } });
    if (!agent || agent.status !== "ACTIVE") throw new HttpError(400, "Choose an active agent.");
  }

  const wallet = await prisma.wallet.findUnique({ where: { userId: input.userId } });
  if (!wallet) throw new HttpError(404, "Wallet not found.");

  if (input.type === "WITHDRAWAL") {
    if (!input.pin) throw new HttpError(400, "Enter your transaction PIN.");
    await verifyPinOrThrow(input.userId, input.pin);
    if (wallet.availableMinor < input.amountMinor) throw new HttpError(400, "Insufficient available balance.");
  }

  let code = randomCode();
  for (let i = 0; i < 3; i++) {
    const clash = await prisma.cashRequest.findUnique({ where: { code } });
    if (!clash) break;
    code = randomCode();
  }

  const txRef = reference("CASH");
  const expiresAt = new Date(Date.now() + 30 * 60_000);

  const created = await prisma.$transaction(async (tx) => {
    if (input.type === "WITHDRAWAL") {
      const held = await tx.wallet.updateMany({
        where: { id: wallet.id, availableMinor: { gte: input.amountMinor } },
        data: {
          availableMinor: { decrement: input.amountMinor },
          heldMinor: { increment: input.amountMinor },
        },
      });
      if (held.count === 0) throw new HttpError(400, "Insufficient available balance.");
    }

    const request = await tx.cashRequest.create({
      data: {
        reference: txRef,
        code,
        customerId: input.userId,
        agentId: input.agentId ?? null,
        type: input.type,
        amountMinor: input.amountMinor,
        feeMinor: CASH_FEE,
        idempotencyKey: input.idempotencyKey,
        expiresAt,
      },
    });

    await notify(
      tx,
      input.userId,
      "PAYMENT",
      input.type === "DEPOSIT" ? "Cash in request created" : "Cash out request created",
      `Show code ${code} to an agent. Ref ${txRef}.`
    );
    return request;
  });

  return {
    id: created.id,
    reference: created.reference,
    code: created.code,
    status: created.status,
    expiresAt: created.expiresAt.toISOString(),
    amountMinor: created.amountMinor.toString(),
    idempotentReplay: false,
  };
}

export async function confirmCashRequest(input: { agentUserId: string; requestId: string }) {
  const agent = await prisma.agent.findUnique({ where: { userId: input.agentUserId } });
  if (!agent) throw new HttpError(403, "Agent profile not found.");
  if (agent.status !== "ACTIVE") throw new HttpError(403, "This agent is not active.");

  const request = await prisma.cashRequest.findUnique({
    where: { id: input.requestId },
    include: { customer: { include: { wallet: true } } },
  });
  if (!request) throw new HttpError(404, "Cash request not found.");
  if (request.status !== "PENDING") throw new HttpError(400, "This request is not pending.");
  if (request.expiresAt < new Date()) {
    await releaseCashHold(request.id);
    throw new HttpError(400, "This request expired.");
  }
  if (request.agentId && request.agentId !== agent.id) {
    throw new HttpError(403, "This request belongs to another agent.");
  }

  const wallet = request.customer.wallet;
  if (!wallet) throw new HttpError(404, "Customer wallet not found.");
  const amount = request.amountMinor;
  const commission = (amount * BigInt(agent.commissionBps)) / 10_000n;
  const txRef = request.reference;

  const result = await prisma.$transaction(async (tx) => {
    if (request.type === "WITHDRAWAL") {
      if (agent.cashBalanceMinor < amount) throw new HttpError(400, "Agent cash balance is too low.");
      if (wallet.balanceMinor < amount || wallet.heldMinor < amount) {
        throw new HttpError(400, "The customer hold is no longer valid.");
      }
      await tx.wallet.update({
        where: { id: wallet.id },
        data: {
          balanceMinor: { decrement: amount },
          heldMinor: { decrement: amount },
        },
      });
      await tx.agent.update({ where: { id: agent.id }, data: { cashBalanceMinor: { decrement: amount } } });
    } else {
      await tx.wallet.update({
        where: { id: wallet.id },
        data: { balanceMinor: { increment: amount }, availableMinor: { increment: amount } },
      });
      await tx.agent.update({ where: { id: agent.id }, data: { cashBalanceMinor: { increment: amount } } });
    }

    const transaction = await tx.transaction.create({
      data: {
        reference: txRef,
        userId: request.customerId,
        type: request.type === "DEPOSIT" ? "CASH_DEPOSIT" : "CASH_WITHDRAWAL",
        direction: request.type === "DEPOSIT" ? "CREDIT" : "DEBIT",
        status: "COMPLETED",
        amountMinor: amount,
        feeMinor: request.feeMinor,
        channel: "AGENT",
        counterpartyName: agent.businessName,
        counterpartyAccount: agent.agentCode,
        counterpartyBank: "RAQAMI agent",
        description: request.type === "DEPOSIT" ? "Agent cash deposit" : "Agent cash withdrawal",
        idempotencyKey: `cash-${request.id}`,
        completedAt: new Date(),
        metadata: JSON.stringify({ agentId: agent.id, commissionMinor: commission.toString(), mode: "SIMULATED" }),
      },
    });

    await ensureChartOfAccounts(tx);
    await ensureLedgerAccount(tx, {
      code: walletLedgerCode(wallet.accountNumber),
      name: `Customer deposit ${wallet.accountNumber}`,
      type: "LIABILITY",
    });
    const lines =
      request.type === "DEPOSIT"
        ? [dr(LEDGER.CASH_SETTLEMENT, amount), cr(walletLedgerCode(wallet.accountNumber), amount)]
        : [dr(walletLedgerCode(wallet.accountNumber), amount), cr(LEDGER.CASH_SETTLEMENT, amount)];
    await postJournal(tx, {
      transactionId: transaction.id,
      description: `Agent cash ${request.type.toLowerCase()} ${txRef}`,
      lines,
    });

    await tx.cashRequest.update({
      where: { id: request.id },
      data: { status: "CONFIRMED", confirmedAt: new Date(), agentId: agent.id },
    });

    await notify(
      tx,
      request.customerId,
      "PAYMENT",
      request.type === "DEPOSIT" ? "Cash deposit confirmed" : "Cash withdrawal confirmed",
      `PKR ${Number(amount) / 100} confirmed by ${agent.businessName}. Ref ${txRef}.`
    );
    return transaction;
  });

  return {
    reference: result.reference,
    status: "CONFIRMED",
    amountMinor: amount.toString(),
    commissionMinor: commission.toString(),
  };
}

async function releaseCashHold(requestId: string) {
  const request = await prisma.cashRequest.findUnique({ where: { id: requestId } });
  if (!request || request.status !== "PENDING" || request.type !== "WITHDRAWAL") return;
  await prisma.$transaction(async (tx) => {
    const wallet = await tx.wallet.findUnique({ where: { userId: request.customerId } });
    if (!wallet) return;
    const release = request.amountMinor < wallet.heldMinor ? request.amountMinor : wallet.heldMinor;
    await tx.wallet.update({
      where: { id: wallet.id },
      data: { heldMinor: { decrement: release }, availableMinor: { increment: release } },
    });
    await tx.cashRequest.update({ where: { id: request.id }, data: { status: "EXPIRED" } });
  });
}

export async function rejectCashRequest(requestId: string) {
  const request = await prisma.cashRequest.findUnique({ where: { id: requestId } });
  if (!request) throw new HttpError(404, "Cash request not found.");
  if (request.status !== "PENDING") throw new HttpError(400, "This request is not pending.");
  await prisma.$transaction(async (tx) => {
    if (request.type === "WITHDRAWAL") {
      const wallet = await tx.wallet.findUnique({ where: { userId: request.customerId } });
      if (wallet) {
        const release = request.amountMinor < wallet.heldMinor ? request.amountMinor : wallet.heldMinor;
        await tx.wallet.update({
          where: { id: wallet.id },
          data: { heldMinor: { decrement: release }, availableMinor: { increment: release } },
        });
      }
    }
    await tx.cashRequest.update({ where: { id: request.id }, data: { status: "REJECTED" } });
  });
}

/* ------------------------------ Savings -------------------------------- */

function savingsLedgerCode(goalId: string) {
  return `SAVINGS:${goalId}`;
}

export async function createSavingsGoal(input: {
  userId: string;
  name: string;
  targetMinor: bigint;
  targetDate?: Date | null;
}) {
  if (!input.name.trim()) throw new HttpError(400, "Enter a goal name.");
  if (input.targetMinor < 10_000n) throw new HttpError(400, "The minimum target is PKR 100.00.");
  const goal = await prisma.savingsGoal.create({
    data: {
      userId: input.userId,
      name: input.name.trim(),
      targetMinor: input.targetMinor,
      targetDate: input.targetDate ?? null,
    },
  });
  await prisma.$transaction(async (tx) => {
    await ensureChartOfAccounts(tx);
    await ensureLedgerAccount(tx, {
      code: savingsLedgerCode(goal.id),
      name: `Savings goal ${goal.name}`,
      type: "LIABILITY",
    });
  });
  return goal;
}

export async function contributeToSavings(input: {
  userId: string;
  goalId: string;
  amountMinor: bigint;
  pin: string;
  idempotencyKey: string;
}) {
  if (input.amountMinor < 10_000n) throw new HttpError(400, "The minimum contribution is PKR 100.00.");
  const replay = await prisma.savingsContribution.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
  });
  if (replay) return { id: replay.id, amountMinor: replay.amountMinor.toString(), idempotentReplay: true };
  await verifyPinOrThrow(input.userId, input.pin);

  const goal = await prisma.savingsGoal.findUnique({ where: { id: input.goalId } });
  if (!goal || goal.userId !== input.userId) throw new HttpError(404, "Savings goal not found.");
  if (goal.status === "CLOSED") throw new HttpError(400, "This goal is closed.");
  const wallet = await prisma.wallet.findUnique({ where: { userId: input.userId } });
  if (!wallet) throw new HttpError(404, "Wallet not found.");
  if (wallet.availableMinor < input.amountMinor) throw new HttpError(400, "Insufficient available balance.");

  const txRef = reference("SAV");
  const result = await prisma.$transaction(async (tx) => {
    const debited = await tx.wallet.updateMany({
      where: { id: wallet.id, availableMinor: { gte: input.amountMinor } },
      data: {
        balanceMinor: { decrement: input.amountMinor },
        availableMinor: { decrement: input.amountMinor },
      },
    });
    if (debited.count === 0) throw new HttpError(400, "Insufficient available balance.");

    const transaction = await tx.transaction.create({
      data: {
        reference: txRef,
        userId: input.userId,
        type: "SAVINGS",
        direction: "DEBIT",
        status: "COMPLETED",
        amountMinor: input.amountMinor,
        channel: "WALLET",
        counterpartyName: goal.name,
        description: `Savings contribution to ${goal.name}`,
        idempotencyKey: input.idempotencyKey,
        completedAt: new Date(),
        metadata: JSON.stringify({ goalId: goal.id, mode: "INTERNAL" }),
      },
    });
    await ensureChartOfAccounts(tx);
    await ensureLedgerAccount(tx, {
      code: savingsLedgerCode(goal.id),
      name: `Savings goal ${goal.name}`,
      type: "LIABILITY",
    });
    await postJournal(tx, {
      transactionId: transaction.id,
      description: `Savings contribution ${txRef}`,
      lines: [
        dr(walletLedgerCode(wallet.accountNumber), input.amountMinor),
        cr(savingsLedgerCode(goal.id), input.amountMinor),
      ],
    });

    const nextBalance = goal.balanceMinor + input.amountMinor;
    await tx.savingsGoal.update({
      where: { id: goal.id },
      data: {
        balanceMinor: { increment: input.amountMinor },
        status: nextBalance >= goal.targetMinor ? "COMPLETED" : "ACTIVE",
      },
    });
    const contribution = await tx.savingsContribution.create({
      data: {
        goalId: goal.id,
        userId: input.userId,
        transactionId: transaction.id,
        amountMinor: input.amountMinor,
        direction: "CONTRIBUTION",
        idempotencyKey: input.idempotencyKey,
      },
    });
    await notify(tx, input.userId, "PAYMENT", "Savings updated", `PKR ${Number(input.amountMinor) / 100} added to ${goal.name}.`);
    return { contribution, transaction };
  });

  return {
    id: result.contribution.id,
    reference: result.transaction.reference,
    amountMinor: result.contribution.amountMinor.toString(),
    idempotentReplay: false,
  };
}

export async function withdrawFromSavings(input: {
  userId: string;
  goalId: string;
  amountMinor: bigint;
  pin: string;
}) {
  if (input.amountMinor < 10_000n) throw new HttpError(400, "The minimum withdrawal is PKR 100.00.");
  await verifyPinOrThrow(input.userId, input.pin);
  const goal = await prisma.savingsGoal.findUnique({ where: { id: input.goalId } });
  if (!goal || goal.userId !== input.userId) throw new HttpError(404, "Savings goal not found.");
  if (goal.balanceMinor < input.amountMinor) throw new HttpError(400, "The goal does not have enough money.");
  const wallet = await prisma.wallet.findUnique({ where: { userId: input.userId } });
  if (!wallet) throw new HttpError(404, "Wallet not found.");

  const txRef = reference("SAV");
  const result = await prisma.$transaction(async (tx) => {
    await tx.wallet.update({
      where: { id: wallet.id },
      data: {
        balanceMinor: { increment: input.amountMinor },
        availableMinor: { increment: input.amountMinor },
      },
    });
    const transaction = await tx.transaction.create({
      data: {
        reference: txRef,
        userId: input.userId,
        type: "SAVINGS",
        direction: "CREDIT",
        status: "COMPLETED",
        amountMinor: input.amountMinor,
        channel: "WALLET",
        counterpartyName: goal.name,
        description: `Savings withdrawal from ${goal.name}`,
        completedAt: new Date(),
        metadata: JSON.stringify({ goalId: goal.id, mode: "INTERNAL" }),
      },
    });
    await ensureChartOfAccounts(tx);
    await ensureLedgerAccount(tx, {
      code: savingsLedgerCode(goal.id),
      name: `Savings goal ${goal.name}`,
      type: "LIABILITY",
    });
    await postJournal(tx, {
      transactionId: transaction.id,
      description: `Savings withdrawal ${txRef}`,
      lines: [
        dr(savingsLedgerCode(goal.id), input.amountMinor),
        cr(walletLedgerCode(wallet.accountNumber), input.amountMinor),
      ],
    });
    const nextBalance = goal.balanceMinor - input.amountMinor;
    await tx.savingsGoal.update({
      where: { id: goal.id },
      data: { balanceMinor: { decrement: input.amountMinor }, status: nextBalance === 0n ? "ACTIVE" : goal.status },
    });
    await tx.savingsContribution.create({
      data: {
        goalId: goal.id,
        userId: input.userId,
        transactionId: transaction.id,
        amountMinor: input.amountMinor,
        direction: "WITHDRAWAL",
      },
    });
    await notify(tx, input.userId, "PAYMENT", "Savings withdrawal", `PKR ${Number(input.amountMinor) / 100} moved back to your wallet.`);
    return transaction;
  });
  return { reference: result.reference, amountMinor: result.amountMinor.toString() };
}

/* ------------------------------ Rewards -------------------------------- */

export async function rewardSummary(userId: string) {
  const now = new Date();
  const [account, campaigns, redemptions, history] = await Promise.all([
    prisma.rewardAccount.findUnique({ where: { userId } }),
    prisma.campaign.findMany({
      where: { status: "ACTIVE", startsAt: { lte: now }, endsAt: { gte: now } },
      orderBy: { endsAt: "asc" },
    }),
    prisma.campaignRedemption.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 20 }),
    prisma.rewardTransaction.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 20 }),
  ]);
  return {
    points: account?.points ?? 0,
    lifetimePoints: account?.lifetimePoints ?? 0,
    tier: account?.tier ?? "BRONZE",
    campaigns: campaigns.map((c) => ({
      id: c.id,
      code: c.code,
      title: c.title,
      description: c.description,
      kind: c.kind,
      rewardPoints: c.rewardPoints,
      cashbackMinor: c.cashbackMinor.toString(),
      minSpendMinor: c.minSpendMinor.toString(),
      endsAt: c.endsAt.toISOString(),
      redeemed: redemptions.some((r) => r.campaignId === c.id),
    })),
    history: history.map((h) => ({
      id: h.id,
      points: h.points,
      cashbackMinor: h.cashbackMinor.toString(),
      kind: h.kind,
      description: h.description,
      createdAt: h.createdAt.toISOString(),
    })),
  };
}

async function creditCashback(
  tx: Tx,
  userId: string,
  amountMinor: bigint,
  description: string
) {
  const wallet = await tx.wallet.findUnique({ where: { userId } });
  if (!wallet) throw new HttpError(404, "Wallet not found.");
  await tx.wallet.update({
    where: { id: wallet.id },
    data: { balanceMinor: { increment: amountMinor }, availableMinor: { increment: amountMinor } },
  });
  const txRef = reference("RWD");
  const transaction = await tx.transaction.create({
    data: {
      reference: txRef,
      userId,
      type: "REWARD",
      direction: "CREDIT",
      status: "COMPLETED",
      amountMinor,
      channel: "ADMIN",
      counterpartyName: "RAQAMI Rewards",
      description,
      completedAt: new Date(),
      metadata: JSON.stringify({ mode: "REWARD" }),
    },
  });
  await ensureChartOfAccounts(tx);
  await ensureLedgerAccount(tx, {
    code: walletLedgerCode(wallet.accountNumber),
    name: `Customer deposit ${wallet.accountNumber}`,
    type: "LIABILITY",
  });
  await postJournal(tx, {
    transactionId: transaction.id,
    description: `Reward credit ${txRef}`,
    lines: [
      dr(LEDGER.REWARDS_EXPENSE, amountMinor),
      cr(walletLedgerCode(wallet.accountNumber), amountMinor),
    ],
  });
  return transaction;
}

export async function redeemCampaign(userId: string, campaignId: string, pin: string) {
  await verifyPinOrThrow(userId, pin);
  const now = new Date();
  const campaign = await prisma.campaign.findUnique({ where: { id: campaignId } });
  if (!campaign) throw new HttpError(404, "Campaign not found.");
  if (campaign.status !== "ACTIVE" || campaign.startsAt > now || campaign.endsAt < now) {
    throw new HttpError(400, "This offer is not active.");
  }
  const [existing, total] = await Promise.all([
    prisma.campaignRedemption.findUnique({
      where: { campaignId_userId: { campaignId, userId } },
    }),
    prisma.campaignRedemption.count({ where: { campaignId } }),
  ]);
  if (existing) throw new HttpError(400, "You already claimed this offer.");
  if (total >= campaign.maxRedemptions) throw new HttpError(400, "This offer is fully claimed.");

  return prisma.$transaction(async (tx) => {
    const redemption = await tx.campaignRedemption.create({
      data: {
        campaignId,
        userId,
        pointsAwarded: campaign.rewardPoints,
        cashbackMinor: campaign.cashbackMinor,
      },
    });
    if (campaign.cashbackMinor > 0n) {
      await creditCashback(tx, userId, campaign.cashbackMinor, `Cashback: ${campaign.title}`);
    }
    if (campaign.rewardPoints > 0) {
      await tx.rewardAccount.upsert({
        where: { userId },
        update: {
          points: { increment: campaign.rewardPoints },
          lifetimePoints: { increment: campaign.rewardPoints },
        },
        create: {
          userId,
          points: campaign.rewardPoints,
          lifetimePoints: campaign.rewardPoints,
        },
      });
    }
    await tx.rewardTransaction.create({
      data: {
        userId,
        points: campaign.rewardPoints,
        cashbackMinor: campaign.cashbackMinor,
        kind: "REDEEM",
        description: `Claimed ${campaign.title}`,
        campaignId,
      },
    });
    await notify(tx, userId, "INFO", "Reward claimed", `${campaign.title} was added to your account.`);
    return {
      id: redemption.id,
      pointsAwarded: redemption.pointsAwarded,
      cashbackMinor: redemption.cashbackMinor.toString(),
    };
  });
}

export async function redeemPoints(userId: string, points: number, pin: string) {
  if (!Number.isInteger(points) || points < 100) throw new HttpError(400, "Redeem at least 100 points.");
  await verifyPinOrThrow(userId, pin);
  const account = await prisma.rewardAccount.findUnique({ where: { userId } });
  if (!account || account.points < points) throw new HttpError(400, "Not enough reward points.");
  const cashback = BigInt(points) * 10n; // 1 point = PKR 0.10

  return prisma.$transaction(async (tx) => {
    await tx.rewardAccount.update({
      where: { userId },
      data: { points: { decrement: points } },
    });
    await creditCashback(tx, userId, cashback, `Reward points redeemed (${points} points)`);
    await tx.rewardTransaction.create({
      data: {
        userId,
        points: -points,
        cashbackMinor: cashback,
        kind: "REDEEM",
        description: `Redeemed ${points} points for PKR ${Number(cashback) / 100}`,
      },
    });
    return { points, cashbackMinor: cashback.toString() };
  });
}

/* ------------------------------ Support -------------------------------- */

export async function createSupportTicket(input: {
  userId: string;
  category: string;
  subject: string;
  description: string;
  transactionId?: string;
  priority?: string;
}) {
  if (!input.subject.trim()) throw new HttpError(400, "Enter a subject.");
  if (!input.description.trim()) throw new HttpError(400, "Describe the problem.");
  const ref = reference("SUP");
  const ticket = await prisma.supportTicket.create({
    data: {
      reference: ref,
      userId: input.userId,
      category: input.category,
      subject: input.subject.trim(),
      description: input.description.trim(),
      transactionId: input.transactionId ?? null,
      priority: input.priority ?? "NORMAL",
      messages: {
        create: {
          authorId: input.userId,
          authorRole: "CUSTOMER",
          body: input.description.trim(),
        },
      },
    },
  });

  if (input.category === "DISPUTE" && input.transactionId) {
    const transaction = await prisma.transaction.findFirst({
      where: { id: input.transactionId, userId: input.userId },
    });
    if (transaction) {
      await prisma.dispute.create({
        data: {
          reference: reference("DSP"),
          ticketId: ticket.id,
          userId: input.userId,
          transactionId: transaction.id,
          reason: input.subject.trim(),
          amountMinor: transaction.amountMinor,
          status: "OPEN",
        },
      });
    }
  }

  return { id: ticket.id, reference: ticket.reference, status: ticket.status };
}

export async function addTicketMessage(input: {
  ticketId: string;
  userId: string;
  body: string;
  staff?: boolean;
}) {
  if (!input.body.trim()) throw new HttpError(400, "Write a message.");
  const ticket = await prisma.supportTicket.findUnique({ where: { id: input.ticketId } });
  if (!ticket) throw new HttpError(404, "Ticket not found.");
  if (!input.staff && ticket.userId !== input.userId) throw new HttpError(403, "This ticket is not yours.");
  if (["CLOSED", "RESOLVED"].includes(ticket.status) && !input.staff) {
    throw new HttpError(400, "This ticket is closed. Open a new ticket.");
  }
  const message = await prisma.ticketMessage.create({
    data: {
      ticketId: ticket.id,
      authorId: input.userId,
      authorRole: input.staff ? "SUPPORT" : "CUSTOMER",
      body: input.body.trim(),
    },
  });
  if (!input.staff && ticket.status === "OPEN") {
    await prisma.supportTicket.update({ where: { id: ticket.id }, data: { status: "IN_PROGRESS" } });
  }
  return { id: message.id, createdAt: message.createdAt.toISOString() };
}

/* --------------------------- Scheduled payments ------------------------ */

function nextRun(from: Date, frequency: string) {
  const next = new Date(from);
  if (frequency === "DAILY") next.setDate(next.getDate() + 1);
  else if (frequency === "WEEKLY") next.setDate(next.getDate() + 7);
  else if (frequency === "MONTHLY") next.setMonth(next.getMonth() + 1);
  return next;
}

export async function createScheduledPayment(input: {
  userId: string;
  type: "TRANSFER" | "BILL";
  frequency: "ONCE" | "DAILY" | "WEEKLY" | "MONTHLY";
  bankCode?: string;
  accountNumber?: string;
  accountTitle?: string;
  providerCode?: string;
  consumerNumber?: string;
  amountMinor: bigint;
  purpose?: string;
  startAt: Date;
  endAt?: Date | null;
  pin: string;
}) {
  await verifyPinOrThrow(input.userId, input.pin);
  if (input.amountMinor < 10_000n) throw new HttpError(400, "The minimum scheduled amount is PKR 100.00.");
  if (input.startAt.getTime() < Date.now() + 60_000) {
    throw new HttpError(400, "Choose a start time at least one minute from now.");
  }
  if (input.type === "TRANSFER") {
    if (!input.bankCode || !findBank(input.bankCode)) throw new HttpError(400, "Choose a bank.");
    if (!input.accountNumber || !input.accountTitle) throw new HttpError(400, "Enter the receiver details.");
  } else {
    if (!input.providerCode || !BILLERS.some((b) => b.code === input.providerCode)) {
      throw new HttpError(400, "Choose a biller.");
    }
    if (!input.consumerNumber) throw new HttpError(400, "Enter the consumer number.");
  }
  const schedule = await prisma.scheduledPayment.create({
    data: {
      userId: input.userId,
      type: input.type,
      frequency: input.frequency,
      bankCode: input.bankCode ?? null,
      accountNumber: input.accountNumber ?? null,
      accountTitle: input.accountTitle ?? null,
      providerCode: input.providerCode ?? null,
      consumerNumber: input.consumerNumber ?? null,
      amountMinor: input.amountMinor,
      purpose: input.purpose ?? null,
      startAt: input.startAt,
      endAt: input.endAt ?? null,
      nextRunAt: input.startAt,
      authorizedAt: new Date(),
    },
  });
  return { id: schedule.id, status: schedule.status, nextRunAt: schedule.nextRunAt.toISOString() };
}

export async function runDueScheduledPayments(limit = 25) {
  const due = await prisma.scheduledPayment.findMany({
    where: { status: "ACTIVE", nextRunAt: { lte: new Date() } },
    orderBy: { nextRunAt: "asc" },
    take: limit,
  });
  const results: Array<{ id: string; status: string; reference?: string }> = [];

  for (const schedule of due) {
    const wallet = await prisma.wallet.findUnique({ where: { userId: schedule.userId } });
    if (!wallet) {
      await prisma.scheduledPayment.update({
        where: { id: schedule.id },
        data: { status: "PAUSED", failureReason: "Wallet not found." },
      });
      results.push({ id: schedule.id, status: "PAUSED" });
      continue;
    }
    const fee = schedule.type === "TRANSFER" ? 2_500n : 0n;
    const total = schedule.amountMinor + fee;
    const idempotencyKey = `sched-${schedule.id}-${schedule.nextRunAt.getTime()}`;
    const existing = await prisma.transaction.findUnique({ where: { idempotencyKey } });
    if (existing) {
      await advanceSchedule(schedule.id, schedule.frequency, schedule.nextRunAt, schedule.endAt);
      results.push({ id: schedule.id, status: "SKIPPED", reference: existing.reference });
      continue;
    }
    if (wallet.availableMinor < total) {
      await prisma.scheduledPayment.update({
        where: { id: schedule.id },
        data: { status: "PAUSED", failureReason: "Insufficient balance at run time." },
      });
      results.push({ id: schedule.id, status: "PAUSED" });
      continue;
    }

    try {
      const txRef = reference("SCH");
      const transaction = await prisma.$transaction(async (tx) => {
        const debited = await tx.wallet.updateMany({
          where: { id: wallet.id, availableMinor: { gte: total } },
          data: {
            balanceMinor: { decrement: total },
            availableMinor: { decrement: total },
          },
        });
        if (debited.count === 0) throw new HttpError(400, "Insufficient balance.");
        const created = await tx.transaction.create({
          data: {
            reference: txRef,
            userId: schedule.userId,
            type: schedule.type === "BILL" ? "BILL" : "TRANSFER",
            direction: "DEBIT",
            status: "COMPLETED",
            amountMinor: schedule.amountMinor,
            feeMinor: fee,
            channel: schedule.type === "BILL" ? "BILLER" : "BANK",
            counterpartyName:
              schedule.type === "BILL" ? schedule.providerCode : schedule.accountTitle,
            counterpartyAccount: schedule.type === "BILL" ? schedule.consumerNumber : schedule.accountNumber,
            counterpartyBank: schedule.type === "BILL" ? "Biller" : findBank(schedule.bankCode ?? "")?.name ?? "Bank",
            description: schedule.purpose ?? `Scheduled ${schedule.type.toLowerCase()}`,
            idempotencyKey,
            completedAt: new Date(),
            metadata: JSON.stringify({ scheduleId: schedule.id, mode: "SCHEDULED" }),
          },
        });
        await ensureChartOfAccounts(tx);
        await ensureLedgerAccount(tx, {
          code: walletLedgerCode(wallet.accountNumber),
          name: `Customer deposit ${wallet.accountNumber}`,
          type: "LIABILITY",
        });
        const creditCode = schedule.type === "BILL" ? LEDGER.BILL_CLEARING : LEDGER.BANK_SETTLEMENT;
        const lines = [
          dr(walletLedgerCode(wallet.accountNumber), schedule.amountMinor),
          cr(creditCode, schedule.amountMinor),
        ];
        if (fee > 0n) {
          lines.push(dr(walletLedgerCode(wallet.accountNumber), fee), cr(LEDGER.FEE_INCOME, fee));
        }
        await postJournal(tx, {
          transactionId: created.id,
          description: `Scheduled payment ${txRef}`,
          lines,
        });
        await notify(tx, schedule.userId, "PAYMENT", "Scheduled payment sent", `PKR ${Number(schedule.amountMinor) / 100} sent. Ref ${txRef}.`);
        return created;
      });
      await advanceSchedule(schedule.id, schedule.frequency, schedule.nextRunAt, schedule.endAt);
      results.push({ id: schedule.id, status: "EXECUTED", reference: transaction.reference });
    } catch (error) {
      await prisma.scheduledPayment.update({
        where: { id: schedule.id },
        data: {
          failureReason: error instanceof Error ? error.message : "Scheduled payment failed.",
        },
      });
      results.push({ id: schedule.id, status: "FAILED" });
    }
  }
  return results;
}

async function advanceSchedule(id: string, frequency: string, from: Date, endAt: Date | null) {
  const next = nextRun(from, frequency);
  const finished = frequency === "ONCE" || (endAt && next > endAt);
  await prisma.scheduledPayment.update({
    where: { id },
    data: {
      lastRunAt: new Date(),
      nextRunAt: finished ? from : next,
      status: finished ? "COMPLETED" : "ACTIVE",
    },
  });
}

/* ------------------------------- Budget -------------------------------- */

const CATEGORY_BY_TYPE: Record<string, string> = {
  TRANSFER: "Transfers",
  BILL: "Bills",
  TOPUP: "Mobile",
  CARD: "Card spending",
  QR: "QR payments",
  CASH_WITHDRAWAL: "Cash",
  SAVINGS: "Savings",
  FEE: "Fees",
};

export async function budgetSummary(userId: string, month?: string) {
  const monthKey = month ?? new Date().toISOString().slice(0, 7);
  const start = new Date(`${monthKey}-01T00:00:00.000Z`);
  const end = new Date(start);
  end.setMonth(end.getMonth() + 1);

  const [budget, transactions] = await Promise.all([
    prisma.budget.findUnique({ where: { userId_month: { userId, month: monthKey } } }),
    prisma.transaction.findMany({
      where: {
        userId,
        direction: "DEBIT",
        status: "COMPLETED",
        createdAt: { gte: start, lt: end },
      },
      select: { type: true, amountMinor: true, feeMinor: true },
    }),
  ]);

  const totals = new Map<string, bigint>();
  for (const t of transactions) {
    const label = CATEGORY_BY_TYPE[t.type] ?? "Other";
    totals.set(label, (totals.get(label) ?? 0n) + t.amountMinor + t.feeMinor);
  }
  const categories = [...totals.entries()]
    .map(([name, value]) => ({ name, valueMinor: value.toString() }))
    .sort((a, b) => Number(BigInt(b.valueMinor) - BigInt(a.valueMinor)));
  const spent = [...totals.values()].reduce((sum, value) => sum + value, 0n);

  return {
    month: monthKey,
    budget: budget
      ? {
          totalMinor: budget.totalMinor.toString(),
          categories: JSON.parse(budget.categories) as Array<{ category: string; limitMinor: string }>,
        }
      : null,
    spentMinor: spent.toString(),
    remainingMinor: budget ? (budget.totalMinor - spent).toString() : null,
    categories,
  };
}
