import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { audit, enforceRateLimit, handle, parseBody } from "@/lib/http";
import { payQr } from "@/lib/services";
import { evaluateTransactionRisk } from "@/lib/risk";
import { prisma } from "@/lib/prisma";
import { parseAmountToMinor } from "@/lib/utils";

const schema = z.object({
  code: z.string().min(3, "Enter or scan a QR code."),
  amount: z.string().optional(),
  pin: z.string().regex(/^\d{4}$/, "Enter your 4 digit transaction PIN."),
  note: z.string().max(140).optional(),
  idempotencyKey: z.string().min(8),
});

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser();
    await enforceRateLimit("qr-pay", 20);
    const body = await parseBody(request, schema);
    const amountMinor = body.amount ? parseAmountToMinor(body.amount) : 0n;

    const result = await payQr({
      payerId: user.id,
      code: body.code,
      amountMinor,
      pin: body.pin,
      note: body.note,
      idempotencyKey: body.idempotencyKey,
    });

    const transaction = await prisma.transaction.findUnique({ where: { reference: result.reference } });
    if (transaction && !result.idempotentReplay) {
      await evaluateTransactionRisk({
        transactionId: transaction.id,
        reference: transaction.reference,
        userId: user.id,
        amountMinor: transaction.amountMinor,
      }).catch((error) => console.error("[risk]", error));
    }
    await audit({
      actorId: user.id,
      actorEmail: user.email,
      action: "QR_PAYMENT",
      entity: "QrPayment",
      entityId: result.reference,
      metadata: { code: body.code, amountMinor: transaction?.amountMinor.toString() },
    });
    return result;
  });
}
