import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { handle, parseBody, enforceRateLimit } from "@/lib/http";
import { refundTransaction } from "@/lib/refunds";
import { parseAmountToMinor } from "@/lib/utils";

export async function GET() {
  return handle(async () => {
    await requireAdmin();
    const refunds = await prisma.refund.findMany({ orderBy: { createdAt: "desc" }, take: 25 });
    return {
      refunds: refunds.map((r) => ({
        id: r.id,
        reference: r.reference,
        transactionReference: r.transactionReference,
        amountMinor: r.amountMinor.toString(),
        kind: r.kind,
        reason: r.reason,
        status: r.status,
        createdBy: r.createdBy,
        createdAt: r.createdAt.toISOString(),
      })),
    };
  });
}

const schema = z.object({
  transactionReference: z.string().min(3, "Enter the transaction reference."),
  amount: z.string().optional(),
  reason: z.string().min(5, "Give a reason for the refund."),
  idempotencyKey: z.string().min(8).optional(),
});

export async function POST(request: Request) {
  return handle(async () => {
    const admin = await requireAdmin();
    await enforceRateLimit("refund", 20);
    const body = await parseBody(request, schema);
    const amountMinor = body.amount?.trim() ? parseAmountToMinor(body.amount) : undefined;

    return refundTransaction({
      transactionReference: body.transactionReference,
      amountMinor,
      reason: body.reason,
      adminId: admin.id,
      adminEmail: admin.email,
      idempotencyKey: body.idempotencyKey,
    });
  });
}
