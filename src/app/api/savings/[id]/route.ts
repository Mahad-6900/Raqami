import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser, HttpError } from "@/lib/auth";
import { audit, handle, parseBody } from "@/lib/http";
import { parseAmountToMinor } from "@/lib/utils";

const schema = z.object({
  name: z.string().min(2).optional(),
  target: z.string().optional(),
  targetDate: z.string().nullable().optional(),
});

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const body = await parseBody(request, schema);
    const goal = await prisma.savingsGoal.findFirst({ where: { id, userId: user.id } });
    if (!goal) throw new HttpError(404, "Savings goal not found.");
    const updated = await prisma.savingsGoal.update({
      where: { id },
      data: {
        ...(body.name ? { name: body.name } : {}),
        ...(body.target ? { targetMinor: parseAmountToMinor(body.target) } : {}),
        ...(body.targetDate !== undefined
          ? { targetDate: body.targetDate ? new Date(body.targetDate) : null }
          : {}),
      },
    });
    await audit({
      actorId: user.id,
      actorEmail: user.email,
      action: "SAVINGS_GOAL_UPDATED",
      entity: "SavingsGoal",
      entityId: id,
    });
    return { id: updated.id, name: updated.name };
  });
}

export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const goal = await prisma.savingsGoal.findFirst({ where: { id, userId: user.id } });
    if (!goal) throw new HttpError(404, "Savings goal not found.");
    if (goal.balanceMinor > 0n) throw new HttpError(400, "Withdraw the balance before you delete this goal.");
    await prisma.savingsGoal.update({ where: { id }, data: { status: "CLOSED" } });
    await audit({
      actorId: user.id,
      actorEmail: user.email,
      action: "SAVINGS_GOAL_CLOSED",
      entity: "SavingsGoal",
      entityId: id,
    });
    return { status: "CLOSED" };
  });
}
