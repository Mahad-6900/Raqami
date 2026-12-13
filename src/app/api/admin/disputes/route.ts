import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { audit, handle, parseBody } from "@/lib/http";

export async function GET() {
  return handle(async () => {
    await requireAdmin();
    const disputes = await prisma.dispute.findMany({
      include: { user: { select: { fullName: true, email: true } } },
      orderBy: { createdAt: "desc" },
      take: 30,
    });
    return {
      disputes: disputes.map((d) => ({
        id: d.id,
        reference: d.reference,
        transactionId: d.transactionId,
        reason: d.reason,
        amountMinor: d.amountMinor.toString(),
        status: d.status,
        customer: d.user.fullName,
        email: d.user.email,
        resolutionNote: d.resolutionNote,
        createdAt: d.createdAt.toISOString(),
      })),
    };
  });
}

const schema = z.object({
  id: z.string(),
  status: z.enum(["OPEN", "UNDER_REVIEW", "APPROVED", "REJECTED"]),
  resolutionNote: z.string().optional(),
});

export async function PATCH(request: Request) {
  return handle(async () => {
    const admin = await requireAdmin();
    const body = await parseBody(request, schema);
    const dispute = await prisma.dispute.update({
      where: { id: body.id },
      data: { status: body.status, resolutionNote: body.resolutionNote ?? null },
    });
    await audit({
      actorId: admin.id,
      actorEmail: admin.email,
      action: "DISPUTE_UPDATED",
      entity: "Dispute",
      entityId: dispute.id,
      metadata: { status: body.status },
    });
    return { id: dispute.id, status: dispute.status };
  });
}
