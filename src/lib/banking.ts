
import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/auth";
import { verifyPinOrThrow } from "@/lib/pin";
import { cr, dr, ensureWalletLedgerAccount, postJournal, LEDGER, walletLedgerCode } from "@/lib/ledger";
import { findBank } from "@/lib/banks";
import { reference } from "@/lib/utils";
import { LIMITS, transferFeeMinor } from "@/lib/banking-lite";

export { LIMITS, transferFeeMinor } from "@/lib/banking-lite";

export type TransferResult = {
  reference: string;
  status: string;
  amountMinor: string;
  feeMinor: string;
  channel: string;
  counterparty: string | null;
  bankName: string | null;
  createdAt: string;
  idempotentReplay: boolean;
};

export async function getWalletForUser(userId: string) {
  const wallet = await prisma.wallet.findUnique({ where: { userId } });
  if (!wallet) throw new HttpError(404, "Wallet not found for this customer.");
  return wallet;
}

export function serializeTransaction(t: {
  id: string;
  reference: string;
  type: string;
  direction: string;
  status: string;
  amountMinor: bigint;
  feeMinor: bigint;
  currency: string;
  channel: string;
  counterpartyName: string | null;
  counterpartyAccount: string | null;
  counterpartyBank: string | null;
  description: string;
  failureReason: string | null;
  createdAt: Date;
  completedAt: Date | null;
}) {
  return {
    id: t.id,
    reference: t.reference,
    type: t.type,
    direction: t.direction,
    status: t.status,
    amountMinor: t.amountMinor.toString(),
    feeMinor: t.feeMinor.toString(),
    currency: t.currency,
    channel: t.channel,
    counterpartyName: t.counterpartyName,
    counterpartyAccount: t.counterpartyAccount,
    counterpartyBank: t.counterpartyBank,
    description: t.description,
    failureReason: t.failureReason,
    createdAt: t.createdAt.toISOString(),
    completedAt: t.completedAt?.toISOString() ?? null,
  };
}

type TransferArgs = {
  userId: string;
  amountMinor: bigint;
  pin: string;
  purpose: string;
  idempotencyKey: string;
  channel: "WALLET" | "BANK" | "WALLET_PROVIDER";
  bankCode: string;
  accountNumber: string;
  accountTitle: string;
  saveBeneficiary?: boolean;
};

/**
 * Core wallet transfer. Runs inside one atomic database transaction with:
 * conditional balance decrement (concurrency guard), idempotency key check,
 * fee posting and a balanced double-entry journal.
 */
export async function executeTransfer(args: TransferArgs): Promise<TransferResult> {
  if (!args.idempotencyKey || args.idempotencyKey.length < 8) {
    throw new HttpError(400, "A valid idempotency key is required.");
  }
  if (args.amountMinor < LIMITS.minTransferMinor) {
    throw new HttpError(400, "The minimum transfer amount is PKR 1.00.");
  }
  if (args.amountMinor > LIMITS.maxTransferMinor) {
    throw new HttpError(400, "The maximum transfer amount is PKR 500,000.00.");
  }

  const existing = await prisma.transaction.findUnique({
    where: { idempotencyKey: args.idempotencyKey },
  });

  if (existing) {
    if (existing.userId !== args.userId) {
      throw new HttpError(409, "This idempotency key cannot be reused.");
    }

    return {
      reference: existing.reference,
      status: existing.status,
      amountMinor: existing.amountMinor.toString(),
      feeMinor: existing.feeMinor.toString(),
      channel: existing.channel,
      counterparty: existing.counterpartyName,
      bankName: existing.counterpartyBank,
      createdAt: existing.createdAt.toISOString(),
      idempotentReplay: true,
    };
  }

  const user = await prisma.user.findUnique({ where: { id: args.userId } });
  if (!user) throw new HttpError(404, "Customer not found.");
  await verifyPinOrThrow(args.userId, args.pin);

  const wallet = await getWalletForUser(args.userId);
  if (wallet.status !== "ACTIVE") throw new HttpError(400, "Your wallet is not active.");

  const bank = findBank(args.bankCode);
  if (!bank) throw new HttpError(400, "Unknown bank or wallet provider.");

  const fee = transferFeeMinor(args.channel);
  const total = args.amountMinor + fee;
  const settlementPending = args.channel === "BANK" && bank.code !== "RAQAMI";

  if (wallet.availableMinor < total) {
    throw new HttpError(400, "Insufficient balance for this transfer and its fee.");
  }

  let destinationWallet = null;
  if (args.channel === "WALLET" && bank.code === "RAQAMI") {
    destinationWallet = await prisma.wallet.findFirst({
      where: { accountNumber: args.accountNumber, status: "ACTIVE" },
    });

    if (!destinationWallet) {
      throw new HttpError(404, "RAQAMI account number not found.");
    }

    if (destinationWallet.userId === args.userId) {
      throw new HttpError(400, "You cannot transfer money to your own wallet.");
    }
  }

  const txRef = reference("RQ");

  return prisma.$transaction(async (tx) => {
    const updated = await tx.wallet.updateMany({
      where: { id: wallet.id, availableMinor: { gte: total } },
      data: {
        balanceMinor: { decrement: total },
        availableMinor: { decrement: total },
      },
    });

    if (updated.count === 0) {
      throw new HttpError(400, "Insufficient balance.");
    }

    const transaction = await tx.transaction.create({
      data: {
        reference: txRef,
        userId: args.userId,
        type: "TRANSFER",
        direction: "DEBIT",
        status: settlementPending ? "PENDING" : "COMPLETED",
        amountMinor: args.amountMinor,
        feeMinor: fee,
        channel: args.channel,
        counterpartyName: args.accountTitle,
        counterpartyAccount: args.accountNumber,
        counterpartyBank: bank.name,
        description: args.purpose,
        idempotencyKey: args.idempotencyKey,
        completedAt: settlementPending ? null : new Date(),
        metadata: JSON.stringify({
          mode: bank.mode,
          purpose: args.purpose,
          settlement: settlementPending ? "AWAITING_BANK" : "SETTLED",
        }),
      },
    });

    const senderLedger = await ensureWalletLedgerAccount(
      tx,
      wallet.id,
      wallet.accountNumber
    );

    const lines = [dr(senderLedger.code, args.amountMinor)];

    if (destinationWallet) {
      const receiverLedger = await ensureWalletLedgerAccount(
        tx,
        destinationWallet.id,
        destinationWallet.accountNumber
      );

      lines.push(cr(receiverLedger.code, args.amountMinor));

      await tx.wallet.update({
        where: { id: destinationWallet.id },
        data: {
          balanceMinor: { increment: args.amountMinor },
          availableMinor: { increment: args.amountMinor },
        },
      });

      await tx.transaction.create({
        data: {
          reference: reference("RQ"),
          userId: destinationWallet.userId,
          type: "TRANSFER",
          direction: "CREDIT",
          status: "COMPLETED",
          amountMinor: args.amountMinor,
          channel: "WALLET",
          counterpartyName: user.fullName,
          counterpartyAccount: wallet.accountNumber,
          counterpartyBank: "RAQAMI",
          description: `Received: ${args.purpose}`,
          completedAt: new Date(),
        },
      });

      await tx.notification.create({
        data: {
          userId: destinationWallet.userId,
          type: "TRANSFER",
          title: "Money received",
          body: `${user.fullName} sent you PKR ${(Number(args.amountMinor) / 100).toLocaleString("en-PK")}.`,
        },
      });
    } else if (args.channel === "BANK") {
      lines.push(cr(LEDGER.BANK_SETTLEMENT, args.amountMinor));
    } else {
      lines.push(cr(LEDGER.BILL_CLEARING, args.amountMinor));
    }

    if (fee > 0n) {
      lines.push(dr(senderLedger.code, fee));
      lines.push(cr(LEDGER.FEE_INCOME, fee));
    }

    await postJournal(tx, {
      transactionId: transaction.id,
      description: `Transfer ${txRef} to ${args.accountTitle}`,
      lines,
    });

    if (args.saveBeneficiary) {
      const exists = await tx.beneficiary.findFirst({
        where: {
          userId: args.userId,
          accountNumber: args.accountNumber,
          bankCode: bank.code,
        },
      });

      if (!exists) {
        await tx.beneficiary.create({
          data: {
            userId: args.userId,
            displayName: args.accountTitle,
            accountTitle: args.accountTitle,
            accountNumber: args.accountNumber,
            bankCode: bank.code,
            bankName: bank.name,
            kind: args.channel === "BANK" ? "BANK" : "WALLET",
          },
        });
      }
    }

    await tx.notification.create({
      data: {
        userId: args.userId,
        type: "TRANSFER",
        title: settlementPending ? "Transfer submitted" : "Transfer completed",
        body: settlementPending
          ? `PKR ${(Number(args.amountMinor) / 100).toLocaleString("en-PK")} sent to ${args.accountTitle} (${bank.short}). Awaiting bank confirmation. Ref ${txRef}.`
          : `PKR ${(Number(args.amountMinor) / 100).toLocaleString("en-PK")} sent to ${args.accountTitle} (${bank.short}). Ref ${txRef}.`,
      },
    });

    return {
      reference: txRef,
      status: settlementPending ? "PENDING" : "COMPLETED",
      amountMinor: args.amountMinor.toString(),
      feeMinor: fee.toString(),
      channel: args.channel,
      counterparty: args.accountTitle,
      bankName: bank.name,
      createdAt: transaction.createdAt.toISOString(),
      idempotentReplay: false,
    };
  });
}

/** Credit a wallet (add money, salary, refund). Always paired with a journal. */
export async function creditWallet(input: {
  userId: string;
  amountMinor: bigint;
  description: string;
  channel?: string;
  reference?: string;
}) {
  const wallet = await getWalletForUser(input.userId);
  const ref = input.reference ?? reference("DEP");

  return prisma.$transaction(async (tx) => {
    await tx.wallet.update({
      where: { id: wallet.id },
      data: {
        balanceMinor: { increment: input.amountMinor },
        availableMinor: { increment: input.amountMinor },
      },
    });

    const transaction = await tx.transaction.create({
      data: {
        reference: ref,
        userId: input.userId,
        type: "DEPOSIT",
        direction: "CREDIT",
        status: "COMPLETED",
        amountMinor: input.amountMinor,
        channel: input.channel ?? "WALLET",
        counterpartyName: "RAQAMI funding",
        description: input.description,
        completedAt: new Date(),
      },
    });

    const ledger = await ensureWalletLedgerAccount(
      tx,
      wallet.id,
      wallet.accountNumber
    );

    await postJournal(tx, {
      transactionId: transaction.id,
      description: `Deposit ${ref}`,
      lines: [
        dr(LEDGER.BANK_SETTLEMENT, input.amountMinor),
        cr(ledger.code, input.amountMinor),
      ],
    });

    await tx.notification.create({
      data: {
        userId: input.userId,
        type: "PAYMENT",
        title: "Deposit received",
        body: `PKR ${(Number(input.amountMinor) / 100).toLocaleString("en-PK")} added to your wallet. Ref ${ref}.`,
      },
    });

    return transaction;
  });
}

/** Debit a wallet for a bill or top-up through the biller clearing account. */
export async function payBill(input: {
  userId: string;
  providerCode: string;
  consumerNumber: string;
  amountMinor: bigint;
  pin: string;
  idempotencyKey: string;
}) {
  if (input.amountMinor < 100n) {
    throw new HttpError(400, "Minimum bill amount is PKR 1.00.");
  }

  if (!input.idempotencyKey || input.idempotencyKey.length < 8) {
    throw new HttpError(400, "A valid idempotency key is required.");
  }

  const existing = await prisma.transaction.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
  });

  if (existing) {
    if (existing.userId !== input.userId) {
      throw new HttpError(409, "This idempotency key cannot be reused.");
    }

    return {
      reference: existing.reference,
      idempotentReplay: true,
      status: existing.status,
    };
  }

  await verifyPinOrThrow(input.userId, input.pin);

  const wallet = await getWalletForUser(input.userId);

  if (wallet.availableMinor < input.amountMinor) {
    throw new HttpError(400, "Insufficient balance for this bill payment.");
  }

  const ref = reference("BL");

  return prisma.$transaction(async (tx) => {
    const updated = await tx.wallet.updateMany({
      where: { id: wallet.id, availableMinor: { gte: input.amountMinor } },
      data: {
        balanceMinor: { decrement: input.amountMinor },
        availableMinor: { decrement: input.amountMinor },
      },
    });

    if (updated.count === 0) {
      throw new HttpError(400, "Insufficient balance.");
    }

    const transaction = await tx.transaction.create({
      data: {
        reference: ref,
        userId: input.userId,
        type: "BILL",
        direction: "DEBIT",
        status: "COMPLETED",
        amountMinor: input.amountMinor,
        channel: "BILLER",
        counterpartyName: input.providerCode,
        counterpartyAccount: input.consumerNumber,
        counterpartyBank: "Biller",
        description: `Bill payment to ${input.providerCode}`,
        idempotencyKey: input.idempotencyKey,
        completedAt: new Date(),
        metadata: JSON.stringify({
          provider: input.providerCode,
          mode: "SIMULATED",
        }),
      },
    });

    const ledger = await ensureWalletLedgerAccount(
      tx,
      wallet.id,
      wallet.accountNumber
    );

    await postJournal(tx, {
      transactionId: transaction.id,
      description: `Bill ${ref} ${input.providerCode}`,
      lines: [
        dr(ledger.code, input.amountMinor),
        cr(LEDGER.BILL_CLEARING, input.amountMinor),
      ],
    });

    await tx.notification.create({
      data: {
        userId: input.userId,
        type: "PAYMENT",
        title: "Bill paid",
        body: `${input.providerCode} bill of PKR ${(Number(input.amountMinor) / 100).toLocaleString("en-PK")} paid (simulated). Ref ${ref}.`,
      },
    });

    return {
      reference: ref,
      idempotentReplay: false,
      status: "COMPLETED",
    };
  });
}
