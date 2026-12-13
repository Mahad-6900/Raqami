import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { audit, handle, parseBody } from "@/lib/http";
import { budgetSummary } from "@/lib/services";
import { parseAmountToMinor } from "@/lib/utils";

const schema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/),
  total: z.string().min(1, "Enter a monthly budget."),
  categories: z
    .array(z.object({ category: z.string().min(1), limit: z.string().min(1) }))
    .max(12)
    .optional(),
});

export async function GET(request: Request) {
  return handle(async () => {
    const user = await requireUser();
    const month = new URL(request.url).searchParams.get("month") ?? undefined;
    return budgetSummary(user.id, month ?? undefined);
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser();
    const body = await parseBody(request, schema);
    const totalMinor = parseAmountToMinor(body.total);
    if (totalMinor < 100_00n) throw new Error("Enter a monthly budget of at least PKR 100.00.");
    const categories = (body.categories ?? []).map((c) => ({
      category: c.category,
      limitMinor: parseAmountToMinor(c.limit).toString(),
    }));
    const budget = await prisma.budget.upsert({
      where: { userId_month: { userId: user.id, month: body.month } },
      update: { totalMinor, categories: JSON.stringify(categories) },
      create: {
        userId: user.id,
        month: body.month,
        totalMinor,
        categories: JSON.stringify(categories),
      },
    });
    await audit({
      actorId: user.id,
      actorEmail: user.email,
      action: "BUDGET_UPDATED",
      entity: "Budget",
      entityId: budget.id,
      metadata: { month: body.month },
    });
    return { month: budget.month, totalMinor: budget.totalMinor.toString() };
  });
}
