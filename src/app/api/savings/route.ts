import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { audit, handle, parseBody } from "@/lib/http";
import { createSavingsGoal } from "@/lib/services";
import { parseAmountToMinor } from "@/lib/utils";

const schema = z.object({
  name: z.string().min(2, "Enter a goal name."),
  target: z.string().min(1, "Enter a target amount."),
  targetDate: z.string().optional(),
});

export async function GET() {
  return handle(async () => {
    const user = await requireUser();
    const goals = await prisma.savingsGoal.findMany({
      where: { userId: user.id, status: { not: "CLOSED" } },
      include: {
        contributions: { orderBy: { createdAt: "desc" }, take: 10 },
      },
      orderBy: { createdAt: "desc" },
    });
    const total = goals.reduce((sum, g) => sum + g.balanceMinor, 0n);
    return {
      totalMinor: total.toString(),
      goals: goals.map((g) => ({
        id: g.id,
        name: g.name,
        targetMinor: g.targetMinor.toString(),
        balanceMinor: g.balanceMinor.toString(),
        targetDate: g.targetDate?.toISOString() ?? null,
        status: g.status,
        progress: g.targetMinor > 0n ? Math.min(100, Number((g.balanceMinor * 100n) / g.targetMinor)) : 0,
        contributions: g.contributions.map((c) => ({
          id: c.id,
          amountMinor: c.amountMinor.toString(),
          direction: c.direction,
          createdAt: c.createdAt.toISOString(),
        })),
      })),
    };
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser();
    const body = await parseBody(request, schema);
    const goal = await createSavingsGoal({
      userId: user.id,
      name: body.name,
      targetMinor: parseAmountToMinor(body.target),
      targetDate: body.targetDate ? new Date(body.targetDate) : null,
    });
    await audit({
      actorId: user.id,
      actorEmail: user.email,
      action: "SAVINGS_GOAL_CREATED",
      entity: "SavingsGoal",
      entityId: goal.id,
    });
    return { id: goal.id, name: goal.name };
  });
}
