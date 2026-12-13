
import { prisma } from "@/lib/prisma";
import {
  cr,
  dr,
  ensureWalletLedgerAccount,
  LEDGER,
  postJournal,
} from "@/lib/ledger";
import { HttpError } from "@/lib/auth";
import type { StripeEvent } from "@/lib/payments";

/**
 * Process Stripe Checkout events.
 * A wallet is credited only when the paid amount and currency exactly
 * match the pending RAQAMI deposit transaction.
 */
export async function processStripeEvent(
  event: StripeEvent
): Promise<"processed" | "ignored"> {
  if (
    event.type !== "checkout.session.completed" &&
    event.type !== "checkout.session.async_payment_succeeded"
  ) {
    return "ignored";
  }

  const session = event.data.object;

  if (session.payment_status !== "paid") {
    return "ignored";
  }

  const transactionId =
    session.metadata?.transactionId ??
    session.client_reference_id ??
    null;

  if (!transactionId) {
    throw new HttpError(400, "Stripe deposit transaction reference is missing.");
  }

  const transaction = await prisma.transaction.findUnique({
    where: { id: transactionId },
  });

  if (!transaction) {
    throw new HttpError(404, "Deposit transaction not found.");
  }

  // Validate the actual Stripe payment before checking completion status.
  if (
    typeof session.amount_total !== "number" ||
    !Number.isSafeInteger(session.amount_total) ||
    session.amount_total < 0
  ) {
    throw new HttpError(400, "Stripe payment amount is invalid.");
  }

  if (BigInt(session.amount_total) !== transaction.amountMinor) {
    throw new HttpError(400, "Stripe payment amount does not match the deposit.");
  }

  const stripeCurrency = session.currency?.toLowerCase();
  const transactionCurrency = transaction.currency.toLowerCase();

  if (!stripeCurrency || stripeCurrency !== transactionCurrency) {
    throw new HttpError(400, "Stripe payment currency does not match the deposit.");
  }

  if (transactionCurrency !== "pkr") {
    throw new HttpError(400, "RAQAMI wallet deposits must be in PKR.");
  }

  if (transaction.type !== "DEPOSIT" || transaction.channel !== "CARD") {
    throw new HttpError(400, "Transaction is not a valid card deposit.");
  }

  if (transaction.status === "COMPLETED") {
    return "processed";
  }

  const wallet = await prisma.wallet.findUnique({
    where: { userId: transaction.userId },
  });

  if (!wallet) {
    throw new HttpError(404, "Wallet not found.");
  }

  await prisma.$transaction(async (tx) => {
    const claimed = await tx.transaction.updateMany({
      where: {
        id: transaction.id,
        status: { not: "COMPLETED" },
      },
      data: {
        status: "COMPLETED",
        completedAt: new Date(),
        metadata: JSON.stringify({
          provider: "stripe",
          checkoutSessionId: session.id ?? null,
        }),
        description: "Card deposit confirmed by payment provider",
      },
    });

    if (claimed.count === 0) return;

    await tx.wallet.update({
      where: { id: wallet.id },
      data: {
        balanceMinor: { increment: transaction.amountMinor },
        availableMinor: { increment: transaction.amountMinor },
      },
    });

    const ledger = await ensureWalletLedgerAccount(
      tx,
      wallet.id,
      wallet.accountNumber
    );

    await postJournal(tx, {
      transactionId: transaction.id,
      description: `Card deposit ${transaction.reference}`,
      lines: [
        dr(LEDGER.CARD_CLEARING, transaction.amountMinor),
        cr(ledger.code, transaction.amountMinor),
      ],
    });

    await tx.notification.create({
      data: {
        userId: transaction.userId,
        type: "PAYMENT",
        title: "Deposit received",
        body: `Your wallet was credited after the payment provider confirmed the deposit. Ref ${transaction.reference}.`,
      },
    });
  });

  return "processed";
}
