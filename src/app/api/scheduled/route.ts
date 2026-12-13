import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { audit, enforceRateLimit, handle, parseBody } from "@/lib/http";
import { createScheduledPayment } from "@/lib/services";
import { parseAmountToMinor } from "@/lib/utils";

const schema = z.object({
  type: z.enum(["TRANSFER", "BILL"]),
  frequency: z.enum(["ONCE", "DAILY", "WEEKLY", "MONTHLY"]),
  bankCode: z.string().optional(),
  accountNumber: z.string().optional(),
  accountTitle: z.string().optional(),
  providerCode: z.string().optional(),
  consumerNumber: z.string().optional(),
  amount: z.string().min(1, "Enter an amount."),
  purpose: z.string().optional(),
  startAt: z.string().min(1, "Choose a start time."),
  endAt: z.string().optional(),
  pin: z.string().regex(/^\d{4}$/, "Enter your 4 digit transaction PIN."),
});

export async function GET() {
  return handle(async () => {
    const user = await requireUser();
    const schedules = await prisma.scheduledPayment.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 30,
    });
    return {
      schedules: schedules.map((s) => ({
        id: s.id,
        type: s.type,
        frequency: s.frequency,
        bankCode: s.bankCode,
        accountNumber: s.accountNumber,
        accountTitle: s.accountTitle,
        providerCode: s.providerCode,
        consumerNumber: s.consumerNumber,
        amountMinor: s.amountMinor.toString(),
        purpose: s.purpose,
        startAt: s.startAt.toISOString(),
        endAt: s.endAt?.toISOString() ?? null,
        nextRunAt: s.nextRunAt.toISOString(),
        lastRunAt: s.lastRunAt?.toISOString() ?? null,
        status: s.status,
        failureReason: s.failureReason,
      })),
    };
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser();
    await enforceRateLimit("scheduled", 10);
    const body = await parseBody(request, schema);
    const result = await createScheduledPayment({
      userId: user.id,
      type: body.type,
      frequency: body.frequency,
      bankCode: body.bankCode,
      accountNumber: body.accountNumber,
      accountTitle: body.accountTitle,
      providerCode: body.providerCode,
      consumerNumber: body.consumerNumber,
      amountMinor: parseAmountToMinor(body.amount),
      purpose: body.purpose,
      startAt: new Date(body.startAt),
      endAt: body.endAt ? new Date(body.endAt) : null,
      pin: body.pin,
    });
    await audit({
      actorId: user.id,
      actorEmail: user.email,
      action: "SCHEDULED_PAYMENT_CREATED",
      entity: "ScheduledPayment",
      entityId: result.id,
      metadata: { type: body.type, frequency: body.frequency, amount: body.amount },
    });
    return result;
  });
}
