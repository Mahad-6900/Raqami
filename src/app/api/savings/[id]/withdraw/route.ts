import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { audit, handle, parseBody } from "@/lib/http";
import { withdrawFromSavings } from "@/lib/services";
import { parseAmountToMinor } from "@/lib/utils";

const schema = z.object({
  amount: z.string().min(1, "Enter an amount."),
  pin: z.string().regex(/^\d{4}$/, "Enter your 4 digit transaction PIN."),
});

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const body = await parseBody(request, schema);
    const result = await withdrawFromSavings({
      userId: user.id,
      goalId: id,
      amountMinor: parseAmountToMinor(body.amount),
      pin: body.pin,
    });
    await audit({
      actorId: user.id,
      actorEmail: user.email,
      action: "SAVINGS_WITHDRAWAL",
      entity: "SavingsGoal",
      entityId: id,
      metadata: { amount: body.amount },
    });
    return result;
  });
}
