
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { HttpError, requireUser } from "@/lib/auth";
import { audit, enforceRateLimit, handle, parseBody } from "@/lib/http";
import { parseAmountToMinor, reference } from "@/lib/utils";
import { createCheckoutSession, paymentConfig } from "@/lib/payments";
import { assertWithinLimits } from "@/lib/limits";

const schema = z.object({
  amount: z.string().min(1, "Enter an amount."),
  idempotencyKey: z.string().min(8),
});

/**
 * Start a PKR card deposit.
 * Wallet credit happens only after a verified Stripe webhook.
 */
export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser();
    await enforceRateLimit("deposit", 10);

    const config = paymentConfig();

    if (!config.configured) {
      throw new HttpError(
        503,
        `Card deposits are not configured. Set ${config.missing.join(" and ")} on the server.`
      );
    }

    if (config.currency !== "pkr") {
      throw new HttpError(
        503,
        "RAQAMI wallet deposits must use PKR. Set PAYMENT_CURRENCY=pkr."
      );
    }

    const body = await parseBody(request, schema);
    const amountMinor = parseAmountToMinor(body.amount);

    if (amountMinor < 100n) {
      throw new HttpError(400, "The minimum deposit is PKR 1.00.");
    }

    if (amountMinor > 500_000_00n) {
      throw new HttpError(400, "The maximum deposit is PKR 500,000.00.");
    }

    await assertWithinLimits(user.id, "DEPOSIT", amountMinor);

    const existing = await prisma.transaction.findUnique({
      where: { idempotencyKey: body.idempotencyKey },
    });

    if (existing) {
      if (
        existing.userId !== user.id ||
        existing.type !== "DEPOSIT" ||
        existing.channel !== "CARD" ||
        existing.amountMinor !== amountMinor
      ) {
        throw new HttpError(
          409,
          "This idempotency key is already associated with another request."
        );
      }

      let meta: { checkoutUrl?: string } = {};

      try {
        meta = existing.metadata
          ? (JSON.parse(existing.metadata) as { checkoutUrl?: string })
          : {};
      } catch {
        meta = {};
      }

      return {
        reference: existing.reference,
        status: existing.status,
        checkoutUrl: meta.checkoutUrl ?? null,
        idempotentReplay: true,
      };
    }

    const ref = reference("DEP");

    const transaction = await prisma.transaction.create({
      data: {
        reference: ref,
        userId: user.id,
        type: "DEPOSIT",
        direction: "CREDIT",
        status: "PENDING",
        amountMinor,
        currency: "PKR",
        channel: "CARD",
        counterpartyName: "Card deposit",
        description: "Card deposit awaiting provider confirmation",
        idempotencyKey: body.idempotencyKey,
        metadata: JSON.stringify({ provider: "stripe" }),
      },
    });

    const origin = new URL(request.url).origin;

    try {
      const session = await createCheckoutSession({
        transactionId: transaction.id,
        reference: ref,
        amountMinor,
        email: user.email,
        origin,
      });

      await prisma.transaction.update({
        where: { id: transaction.id },
        data: {
          metadata: JSON.stringify({
            provider: "stripe",
            checkoutSessionId: session.sessionId,
            checkoutUrl: session.url,
          }),
        },
      });

      await audit({
        actorId: user.id,
        actorEmail: user.email,
        action: "DEPOSIT_CHECKOUT_CREATED",
        entity: "Transaction",
        entityId: ref,
        metadata: {
          amountMinor: amountMinor.toString(),
          currency: "PKR",
          provider: "stripe",
        },
      });

      return {
        reference: ref,
        status: "PENDING",
        checkoutUrl: session.url,
        idempotentReplay: false,
      };
    } catch (error) {
      await prisma.transaction.update({
        where: { id: transaction.id },
        data: {
          status: "FAILED",
          failureReason:
            error instanceof Error
              ? error.message
              : "Provider request failed.",
        },
      });

      throw new HttpError(
        502,
        error instanceof Error
          ? error.message
          : "The payment provider is unavailable."
      );
    }
  });
}

/** Report deposit availability without exposing credentials. */
export async function GET() {
  return handle(async () => {
    await requireUser();

    const config = paymentConfig();

    return {
      provider: "stripe",
      configured: config.configured,
      currency: config.currency.toUpperCase(),
      missing: config.missing,
    };
  });
}
