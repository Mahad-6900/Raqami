import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { audit, handle, parseBody } from "@/lib/http";
import { payBill, serializeTransaction } from "@/lib/banking";
import { assertWithinLimits } from "@/lib/limits";
import { evaluateTransactionRisk } from "@/lib/risk";
import { parseAmountToMinor } from "@/lib/utils";
import { BILLERS } from "@/lib/banks";

const schema = z.object({
  providerCode: z.string().min(1, "Choose a provider."),
  consumerNumber: z.string().min(4, "Enter the consumer number."),
  amount: z.string().min(1, "Enter an amount."),
  pin: z.string().regex(/^\d{4}$/, "Enter your 4 digit transaction PIN."),
  idempotencyKey: z.string().min(8),
});

export async function GET() {
  return handle(async () => {
    const user = await requireUser();
    const [providers, history] = await Promise.all([
      prisma.paymentProvider.findMany({ orderBy: { name: "asc" } }),
      prisma.transaction.findMany({
        where: { userId: user.id, type: { in: ["BILL", "TOPUP"] } },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
    ]);
    return {
      providers: providers.map((p) => ({
        code: p.code,
        name: p.name,
        category: p.category,
        mode: p.mode,
        consumerLabel: BILLERS.find((b) => b.code === p.code)?.consumerLabel ?? "Consumer number",
      })),
      history: history.map(serializeTransaction),
    };
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser();
    const body = await parseBody(request, schema);
    const provider = BILLERS.find((b) => b.code === body.providerCode);
    if (!provider) throw new Error("Choose a valid provider.");

    const amountMinor = parseAmountToMinor(body.amount);
    await assertWithinLimits(user.id, "BILL", amountMinor);

    const result = await payBill({
      userId: user.id,
      providerCode: provider.code,
      consumerNumber: body.consumerNumber,
      amountMinor,
      pin: body.pin,
      idempotencyKey: body.idempotencyKey,
    });

    const transaction = await prisma.transaction.findUnique({ where: { reference: result.reference } });
    if (transaction) {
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
      action: "BILL_PAID",
      entity: "Transaction",
      entityId: result.reference,
      metadata: { provider: provider.code, mode: "SIMULATED" },
    });

    return { ...result, provider: provider.name, mode: provider.mode };
  });
}
