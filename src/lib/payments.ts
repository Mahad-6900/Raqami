
import crypto from "node:crypto";

/**
 * Stripe Checkout payment provider.
 * Wallet deposits are denominated in PKR.
 */
export const PAYMENT_PROVIDER = "stripe";

export function paymentConfig() {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();

  return {
    secretKey,
    webhookSecret,
    currency: (process.env.PAYMENT_CURRENCY ?? "pkr").toLowerCase(),
    configured: Boolean(secretKey && webhookSecret),
    missing: [
      !secretKey ? "STRIPE_SECRET_KEY" : null,
      !webhookSecret ? "STRIPE_WEBHOOK_SECRET" : null,
    ].filter(Boolean) as string[],
  };
}

export type CheckoutInput = {
  transactionId: string;
  reference: string;
  amountMinor: bigint;
  email: string;
  origin: string;
};

export async function createCheckoutSession(input: CheckoutInput) {
  const config = paymentConfig();

  if (!config.secretKey) {
    throw new Error("STRIPE_SECRET_KEY is not set.");
  }

  if (config.currency !== "pkr") {
    throw new Error("RAQAMI wallet deposits must use PKR.");
  }

  const appUrl = (process.env.APP_URL ?? input.origin).replace(/\/$/, "");

  const params = new URLSearchParams({
    mode: "payment",
    success_url: `${appUrl}/dashboard/transfer?deposit=success&ref=${encodeURIComponent(input.reference)}`,
    cancel_url: `${appUrl}/dashboard/transfer?deposit=cancelled&ref=${encodeURIComponent(input.reference)}`,
    customer_email: input.email,
    client_reference_id: input.transactionId,
    "metadata[transactionId]": input.transactionId,
    "metadata[customerReference]": input.reference,
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": config.currency,
    "line_items[0][price_data][unit_amount]": input.amountMinor.toString(),
    "line_items[0][price_data][product_data][name]": "RAQAMI wallet deposit",
    "payment_intent_data[metadata][transactionId]": input.transactionId,
  });

  const response = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.secretKey}`,
      "Content-Type": "application/x-www-form-urlencoded",
      "Idempotency-Key": `deposit-${input.transactionId}`,
    },
    body: params.toString(),
  });

  const payload = (await response.json()) as {
    id?: string;
    url?: string;
    error?: { message?: string };
  };

  if (!response.ok || !payload.url) {
    throw new Error(
      payload.error?.message ?? "The payment provider rejected the request."
    );
  }

  return {
    sessionId: payload.id ?? null,
    url: payload.url,
  };
}

/** Verify a Stripe-Signature header against the raw request body. */
export function verifyStripeSignature(
  rawBody: string,
  header: string | null,
  secret: string
): boolean {
  if (!header) return false;

  const parts = header.split(",").reduce<Record<string, string[]>>(
    (acc, item) => {
      const [key, value] = item.split("=");
      if (!key || !value) return acc;
      (acc[key] ??= []).push(value);
      return acc;
    },
    {}
  );

  const timestamp = parts.t?.[0];
  const signatures = parts.v1 ?? [];

  if (!timestamp || !signatures.length) return false;

  const age = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (!Number.isFinite(age) || age > 300) return false;

  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody}`)
    .digest("hex");

  return signatures.some((signature) => {
    const a = Buffer.from(signature, "utf8");
    const b = Buffer.from(expected, "utf8");

    return a.length === b.length && crypto.timingSafeEqual(a, b);
  });
}

export type StripeEvent = {
  id: string;
  type: string;
  data: {
    object: {
      id?: string;
      client_reference_id?: string | null;
      payment_status?: string;
      amount_total?: number | null;
      currency?: string | null;
      metadata?: Record<string, string> | null;
    };
  };
};
