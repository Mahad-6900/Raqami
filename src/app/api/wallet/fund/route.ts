import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { HttpError, requireUser } from "@/lib/auth";
import { verifyPin } from "@/lib/crypto";
import { audit, enforceRateLimit, handle, parseBody } from "@/lib/http";
import { getWalletForUser } from "@/lib/banking";
import { cr, dr, ensureWalletLedgerAccount, postJournal, LEDGER } from "@/lib/ledger";
import { parseAmountToMinor, reference } from "@/lib/utils";

const schema = z.object({
  amount: z.string().min(1, "Enter an amount."),
  pin: z.string().regex(/^\d{4}$/, "Enter your 4 digit transaction PIN."),
  idempotencyKey: z.string().min(8),
});

/**
 * Withdrawal from the wallet. There is no fake top-up path here: money can
 * only enter the wallet through a confirmed payment-provider deposit or an
 * incoming transfer.
 */
export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser();
    await enforceRateLimit("fund", 15);
    const body = await parseBody(request, schema);
    const amountMinor = parseAmountToMinor(body.amount);

    if (amountMinor < 100n) throw new HttpError(400, "The minimum amount is PKR 1.00.");
    if (amountMinor > 50_000_000n) throw new HttpError(400, "The maximum amount is PKR 500,000.00.");

    const existing = await prisma.transaction.findUnique({ where: { idempotencyKey: body.idempotencyKey } });
    if (existing) {
      return { reference: existing.reference, status: existing.status, idempotentReplay: true };
    }

    const record = await prisma.user.findUnique({ where: { id: user.id } });
    if (!record || !verifyPin(body.pin, record.pinHash)) throw new HttpError(400, "Invalid transaction PIN.");

    const wallet = await getWalletForUser(user.id);
    if (wallet.availableMinor < amountMinor) {
      throw new HttpError(400, "Insufficient balance for this withdrawal.");
    }
    const ref = reference("WD");

    const result = await prisma.$transaction(async (tx) => {
      const updated = await tx.wallet.updateMany({
        where: { id: wallet.id, availableMinor: { gte: amountMinor } },
        data: { balanceMinor: { decrement: amountMinor }, availableMinor: { decrement: amountMinor } },
      });
      if (updated.count === 0) throw new HttpError(400, "Insufficient balance.");

      const transaction = await tx.transaction.create({
        data: {
          reference: ref,
          userId: user.id,
          type: "WITHDRAWAL",
          direction: "DEBIT",
          status: "COMPLETED",
          amountMinor,
          channel: "BANK",
          counterpartyName: "Linked bank account",
          description: "Withdrawal to linked bank account",
          idempotencyKey: body.idempotencyKey,
          completedAt: new Date(),
        },
      });

      const ledger = await ensureWalletLedgerAccount(tx, wallet.id, wallet.accountNumber);
      await postJournal(tx, {
        transactionId: transaction.id,
        description: `Withdrawal ${ref}`,
        lines: [dr(ledger.code, amountMinor), cr(LEDGER.BANK_SETTLEMENT, amountMinor)],
      });

      return transaction;
    });

    await prisma.notification.create({
      data: {
        userId: user.id,
        type: "PAYMENT",
        title: "Withdrawal completed",
        body: `Your withdrawal was recorded on the ledger. Ref ${ref}.`,
      },
    });

    await audit({
      actorId: user.id,
      actorEmail: user.email,
      action: "WALLET_WITHDRAWAL",
      entity: "Transaction",
      entityId: result.reference,
      metadata: { amountMinor: amountMinor.toString() },
    });

    return { reference: result.reference, status: "COMPLETED", idempotentReplay: false };
  });
}
