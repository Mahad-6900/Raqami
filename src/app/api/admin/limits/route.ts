import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { audit, handle, parseBody } from "@/lib/http";
import { CHANNEL_LABELS, isLimitChannel, limitsForUser } from "@/lib/limits";
import { parseAmountToMinor } from "@/lib/utils";

export async function GET(request: Request) {
  return handle(async () => {
    await requireAdmin();
    const url = new URL(request.url);
    const q = url.searchParams.get("q")?.trim() ?? "";
    const customers = await prisma.user.findMany({
      where: {
        role: "CUSTOMER",
        ...(q ? { OR: [{ email: { contains: q } }, { fullName: { contains: q } }] } : {}),
      },
      select: { id: true, fullName: true, email: true },
      orderBy: { createdAt: "desc" },
      take: 25,
    });

    const limits = await Promise.all(
      customers.map(async (customer) => ({
        userId: customer.id,
        fullName: customer.fullName,
        email: customer.email,
        channels: await limitsForUser(customer.id),
      }))
    );

    return {
      channels: Object.entries(CHANNEL_LABELS).map(([value, label]) => ({ value, label })),
      customers: limits,
    };
  });
}

const schema = z.object({
  userId: z.string().min(1),
  channel: z.string().refine(isLimitChannel, "Unknown limit channel."),
  daily: z.string().min(1),
  weekly: z.string().min(1),
  monthly: z.string().min(1),
});

export async function PATCH(request: Request) {
  return handle(async () => {
    const admin = await requireAdmin();
    const body = await parseBody(request, schema);
    const dailyMinor = parseAmountToMinor(body.daily);
    const weeklyMinor = parseAmountToMinor(body.weekly);
    const monthlyMinor = parseAmountToMinor(body.monthly);
    if (dailyMinor <= 0n || weeklyMinor <= 0n || monthlyMinor <= 0n) {
      throw new Error("Limits must be greater than zero.");
    }
    if (dailyMinor > weeklyMinor || weeklyMinor > monthlyMinor) {
      throw new Error("Limits must increase from daily to weekly to monthly.");
    }

    const limit = await prisma.transactionLimit.upsert({
      where: { userId_channel: { userId: body.userId, channel: body.channel } },
      update: { dailyMinor, weeklyMinor, monthlyMinor, updatedBy: admin.email },
      create: {
        userId: body.userId,
        channel: body.channel,
        dailyMinor,
        weeklyMinor,
        monthlyMinor,
        updatedBy: admin.email,
      },
    });

    await audit({
      actorId: admin.id,
      actorEmail: admin.email,
      action: "LIMITS_UPDATED",
      entity: "TransactionLimit",
      entityId: limit.id,
      metadata: {
        userId: body.userId,
        channel: body.channel,
        dailyMinor: dailyMinor.toString(),
        weeklyMinor: weeklyMinor.toString(),
        monthlyMinor: monthlyMinor.toString(),
      },
    });

    return { userId: limit.userId, channel: limit.channel };
  });
}
