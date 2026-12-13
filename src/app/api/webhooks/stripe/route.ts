import { prisma } from "@/lib/prisma";
import { paymentConfig, verifyStripeSignature, type StripeEvent } from "@/lib/payments";
import { processStripeEvent } from "@/lib/webhooks";
import { HttpError } from "@/lib/auth";

/**
 * Stripe webhook. The signature and timestamp are checked against the raw
 * body, each event is stored once by its provider id, and the deposit is
 * credited exactly once inside a balanced journal transaction.
 */
export async function POST(request: Request) {
  const config = paymentConfig();
  if (!config.webhookSecret) {
    return Response.json({ error: "Webhook signing secret is not configured." }, { status: 503 });
  }

  const rawBody = await request.text();
  const signature = request.headers.get("stripe-signature");
  if (!verifyStripeSignature(rawBody, signature, config.webhookSecret)) {
    return Response.json({ error: "Invalid signature." }, { status: 400 });
  }

  let event: StripeEvent;
  try {
    event = JSON.parse(rawBody) as StripeEvent;
  } catch {
    return Response.json({ error: "Invalid payload." }, { status: 400 });
  }
  if (!event?.id || !event?.type) return Response.json({ error: "Invalid event." }, { status: 400 });

  const seen = await prisma.webhookEvent.findFirst({
    where: { provider: "stripe", externalId: event.id },
  });
  if (seen?.status === "PROCESSED") {
    return Response.json({ received: true, duplicate: true });
  }
  if (!seen) {
    try {
      await prisma.webhookEvent.create({
        data: {
          provider: "stripe",
          eventType: event.type,
          externalId: event.id,
          payload: rawBody.slice(0, 20_000),
          signature: signature ?? null,
          status: "RECEIVED",
          attempts: 1,
        },
      });
    } catch {
      // A concurrent delivery already stored this event; it will be processed by
      // the other request. This keeps the endpoint idempotent under retries.
      return Response.json({ received: true, duplicate: true });
    }
  } else {
    await prisma.webhookEvent.update({
      where: { id: seen.id },
      data: { attempts: { increment: 1 }, status: "RECEIVED" },
    });
  }

  try {
    await processStripeEvent(event);
    await prisma.webhookEvent.updateMany({
      where: { provider: "stripe", externalId: event.id },
      data: { status: "PROCESSED", processedAt: new Date(), lastError: null },
    });
    return Response.json({ received: true });
  } catch (error) {
    const message = error instanceof HttpError ? error.message : "Webhook processing failed.";
    await prisma.webhookEvent.updateMany({
      where: { provider: "stripe", externalId: event.id },
      data: {
        status: "FAILED",
        lastError: message,
        nextRetryAt: new Date(Date.now() + 60 * 1000),
      },
    });
    return Response.json({ error: message }, { status: 500 });
  }
}
