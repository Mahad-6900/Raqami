import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/auth";
import { cr, dr, ensureChartOfAccounts, ensureWalletLedgerAccount, LEDGER, postJournal } from "@/lib/ledger";
import { reference } from "@/lib/utils";

/**
 * Admin refund / reversal workflow.
 *
 * A refund credits the customer's wallet and debits the refund clearing
 * account, so the journal stays balanced. Full and partial refunds are
 * supported, duplicates are blocked by an idempotency key, and the original
 * payment is marked REFUNDED once the refunded total reaches its amount.
 */
export async function refundTransaction(input: {
  transactionReference: string;
  amountMinor?: bigint;
  reason: string;
  adminId: string | null;
  adminEmail: string;
  idempotencyKey?: string;
}) {
  const original = await prisma.transaction.findUnique({
    where: { reference: input.transactionReference.trim().toUpperCase() },
  });
  if (!original) throw new HttpError(404, "Transaction not found.");
  if (original.direction !== "DEBIT" || !["TRANSFER", "BILL", "TOPUP"].includes(original.type)) {
    throw new HttpError(
      400,
      "Only outgoing transfers, bill payments and top-ups can be refunded here. Card deposits must be refunded through the payment provider."
    );
  }
  if (original.status === "FAILED" || original.status === "REVERSED") {
    throw new HttpError(400, "This transaction cannot be refunded.");
  }
  if (input.amountMinor !== undefined && input.amountMinor <= 0n) {
    throw new HttpError(400, "Refund amount must be greater than zero.");
  }

  const idempotencyKey = input.idempotencyKey?.trim() || undefined;
  if (idempotencyKey) {
    const duplicate = await prisma.refund.findUnique({ where: { idempotencyKey } });
    if (duplicate) {
      return {
        reference: duplicate.reference,
        status: duplicate.status,
        amountMinor: duplicate.amountMinor.toString(),
        idempotentReplay: true,
      };
    }
  }

  const alreadyRefunded = await prisma.refund.aggregate({
    where: { transactionId: original.id, status: "COMPLETED" },
    _sum: { amountMinor: true },
  });
  const refundedSoFar = alreadyRefunded._sum.amountMinor ?? 0n;
  const remaining = original.amountMinor - refundedSoFar;
  if (remaining <= 0n) throw new HttpError(400, "This transaction is already fully refunded.");

  const amountMinor = input.amountMinor ?? remaining;
  if (amountMinor > remaining) {
    throw new HttpError(
      400,
      `The refund is higher than the remaining amount of PKR ${(Number(remaining) / 100).toLocaleString("en-PK")}.`
    );
  }

  const wallet = await prisma.wallet.findUnique({ where: { userId: original.userId } });
  if (!wallet) throw new HttpError(404, "Customer wallet not found.");

  const refundRef = reference("RFD");
  const reversalRef = reference("REV");

  const result = await prisma.$transaction(async (tx) => {
    const reversal = await tx.transaction.create({
      data: {
        reference: reversalRef,
        userId: original.userId,
        type: "REFUND",
        direction: "CREDIT",
        status: "COMPLETED",
        amountMinor,
        channel: "ADMIN",
        counterpartyName: "RAQAMI refund",
        counterpartyAccount: original.reference,
        counterpartyBank: original.counterpartyBank ?? "RAQAMI",
        description: `Refund for ${original.reference}: ${input.reason}`,
        completedAt: new Date(),
        metadata: JSON.stringify({ originalReference: original.reference, refundReference: refundRef }),
      },
    });

    await tx.wallet.update({
      where: { id: wallet.id },
      data: {
        balanceMinor: { increment: amountMinor },
        availableMinor: { increment: amountMinor },
      },
    });

    await ensureChartOfAccounts(tx);
    const ledger = await ensureWalletLedgerAccount(tx, wallet.id, wallet.accountNumber);
    await postJournal(tx, {
      transactionId: reversal.id,
      description: `Refund ${refundRef} for ${original.reference}`,
      lines: [dr(LEDGER.REFUND_CLEARING, amountMinor), cr(ledger.code, amountMinor)],
    });

    const refund = await tx.refund.create({
      data: {
        reference: refundRef,
        transactionId: original.id,
        transactionReference: original.reference,
        userId: original.userId,
        amountMinor,
        kind: amountMinor === original.amountMinor ? "FULL" : "PARTIAL",
        reason: input.reason,
        status: "COMPLETED",
        reversalTransactionId: reversal.id,
        idempotencyKey,
        createdBy: input.adminId,
      },
    });

    if (refundedSoFar + amountMinor >= original.amountMinor) {
      await tx.transaction.update({
        where: { id: original.id },
        data: {
          status: "REFUNDED",
          metadata: JSON.stringify({
            ...(original.metadata ? (JSON.parse(original.metadata) as Record<string, unknown>) : {}),
            refundedAt: new Date().toISOString(),
            refundReference: refundRef,
          }),
        },
      });
    }

    await tx.notification.create({
      data: {
        userId: original.userId,
        type: "PAYMENT",
        title: "Refund processed",
        body: `PKR ${(Number(amountMinor) / 100).toLocaleString("en-PK")} was refunded to your wallet for ${original.reference}. Ref ${refundRef}.`,
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: input.adminId,
        actorEmail: input.adminEmail,
        action: "REFUND_PROCESSED",
        entity: "Transaction",
        entityId: original.id,
        metadata: JSON.stringify({
          refundReference: refundRef,
          amountMinor: amountMinor.toString(),
          reason: input.reason,
        }),
      },
    });

    return refund;
  });

  return {
    reference: result.reference,
    status: result.status,
    amountMinor: result.amountMinor.toString(),
    idempotentReplay: false,
  };
}
