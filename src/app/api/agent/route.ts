import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser, HttpError } from "@/lib/auth";
import { audit, handle, parseBody } from "@/lib/http";
import { confirmCashRequest, rejectCashRequest } from "@/lib/services";

export async function GET() {
  return handle(async () => {
    const user = await requireUser();
    const agent = await prisma.agent.findUnique({ where: { userId: user.id } });
    if (!agent) throw new HttpError(403, "Agent profile not found.");

    const [pending, recent] = await Promise.all([
      prisma.cashRequest.findMany({
        where: { status: "PENDING", OR: [{ agentId: agent.id }, { agentId: null }] },
        include: { customer: { select: { fullName: true, email: true } } },
        orderBy: { createdAt: "asc" },
      }),
      prisma.cashRequest.findMany({
        where: { agentId: agent.id, status: { in: ["CONFIRMED", "REJECTED", "EXPIRED"] } },
        include: { customer: { select: { fullName: true } } },
        orderBy: { confirmedAt: "desc" },
        take: 20,
      }),
    ]);

    const confirmed = recent.filter((r) => r.status === "CONFIRMED");
    const volume = confirmed.reduce((sum, r) => sum + r.amountMinor, 0n);
    const commission = (volume * BigInt(agent.commissionBps)) / 10_000n;

    return {
      agent: {
        id: agent.id,
        agentCode: agent.agentCode,
        businessName: agent.businessName,
        city: agent.city,
        area: agent.area,
        status: agent.status,
        cashBalanceMinor: agent.cashBalanceMinor.toString(),
        dailyLimitMinor: agent.dailyLimitMinor.toString(),
        commissionBps: agent.commissionBps,
      },
      stats: {
        pendingCount: pending.length,
        confirmedCount: confirmed.length,
        volumeMinor: volume.toString(),
        commissionMinor: commission.toString(),
      },
      pending: pending.map((r) => ({
        id: r.id,
        reference: r.reference,
        code: r.code,
        type: r.type,
        amountMinor: r.amountMinor.toString(),
        customer: r.customer.fullName,
        email: r.customer.email,
        expiresAt: r.expiresAt.toISOString(),
        createdAt: r.createdAt.toISOString(),
      })),
      recent: recent.map((r) => ({
        id: r.id,
        reference: r.reference,
        type: r.type,
        amountMinor: r.amountMinor.toString(),
        status: r.status,
        customer: r.customer.fullName,
        createdAt: (r.confirmedAt ?? r.createdAt).toISOString(),
      })),
    };
  });
}

const schema = z.object({
  id: z.string().min(1),
  action: z.enum(["CONFIRM", "REJECT"]),
});

export async function PATCH(request: Request) {
  return handle(async () => {
    const user = await requireUser();
    const body = await parseBody(request, schema);
    const result =
      body.action === "CONFIRM"
        ? await confirmCashRequest({ agentUserId: user.id, requestId: body.id })
        : await rejectCashRequest(body.id);

    await audit({
      actorId: user.id,
      actorEmail: user.email,
      action: `CASH_REQUEST_${body.action}`,
      entity: "CashRequest",
      entityId: body.id,
      metadata: { mode: "SIMULATED" },
    });
    return result ?? { status: "REJECTED" };
  });
}
