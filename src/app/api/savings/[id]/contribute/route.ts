import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { audit, enforceRateLimit, handle, parseBody } from "@/lib/http";
import { contributeToSavings } from "@/lib/services";
import { parseAmountToMinor } from "@/lib/utils";

const schema = z.object({
  amount: z.string().min(1, "Enter an amount."),
  pin: z.string().regex(/^\d{4}$/, "Enter your 4 digit transaction PIN."),
  idempotencyKey: z.string().min(8),
});

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    await enforceRateLimit("savings", 20);
    const { id } = await ctx.params;
    const body = await parseBody(request, schema);
    const result = await contributeToSavings({
      userId: user.id,
      goalId: id,
      amountMinor: parseAmountToMinor(body.amount),
      pin: body.pin,
      idempotencyKey: body.idempotencyKey,
    });
    await audit({
      actorId: user.id,
      actorEmail: user.email,
      action: "SAVINGS_CONTRIBUTION",
      entity: "SavingsGoal",
      entityId: id,
      metadata: { amount: body.amount },
    });
    return result;
  });
}
