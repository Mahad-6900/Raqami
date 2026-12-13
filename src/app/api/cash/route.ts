import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { audit, enforceRateLimit, handle, parseBody } from "@/lib/http";
import { createCashRequest } from "@/lib/services";
import { parseAmountToMinor } from "@/lib/utils";

const schema = z.object({
  type: z.enum(["DEPOSIT", "WITHDRAWAL"]),
  amount: z.string().min(1, "Enter an amount."),
  pin: z.string().regex(/^\d{4}$/).optional(),
  agentId: z.string().optional(),
  idempotencyKey: z.string().min(8),
});

export async function GET(request: Request) {
  return handle(async () => {
    const user = await requireUser();
    const city = new URL(request.url).searchParams.get("city")?.trim() ?? "";
    const [wallet, agents, requests] = await Promise.all([
      prisma.wallet.findUnique({ where: { userId: user.id } }),
      prisma.agent.findMany({
        where: {
          status: "ACTIVE",
          ...(city ? { city: { contains: city } } : {}),
        },
        orderBy: { city: "asc" },
        take: 30,
      }),
      prisma.cashRequest.findMany({
        where: { customerId: user.id },
        orderBy: { createdAt: "desc" },
        take: 20,
        include: { agent: { select: { businessName: true, city: true, agentCode: true } } },
      }),
    ]);
    return {
      wallet: wallet
        ? {
            availableMinor: wallet.availableMinor.toString(),
            heldMinor: wallet.heldMinor.toString(),
          }
        : null,
      agents: agents.map((a) => ({
        id: a.id,
        agentCode: a.agentCode,
        businessName: a.businessName,
        city: a.city,
        area: a.area,
        address: a.address,
        status: a.status,
        lat: a.lat,
        lng: a.lng,
        commissionBps: a.commissionBps,
        cashAvailable: a.cashBalanceMinor > 0n,
      })),
      requests: requests.map((r) => ({
        id: r.id,
        reference: r.reference,
        code: r.code,
        type: r.type,
        amountMinor: r.amountMinor.toString(),
        feeMinor: r.feeMinor.toString(),
        status: r.status,
        agent: r.agent ? { businessName: r.agent.businessName, city: r.agent.city } : null,
        expiresAt: r.expiresAt.toISOString(),
        createdAt: r.createdAt.toISOString(),
      })),
    };
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser();
    await enforceRateLimit("cash-request", 15);
    const body = await parseBody(request, schema);
    const result = await createCashRequest({
      userId: user.id,
      type: body.type,
      amountMinor: parseAmountToMinor(body.amount),
      pin: body.pin,
      agentId: body.agentId,
      idempotencyKey: body.idempotencyKey,
    });
    await audit({
      actorId: user.id,
      actorEmail: user.email,
      action: `CASH_${body.type}_REQUESTED`,
      entity: "CashRequest",
      entityId: result.reference,
      metadata: { amount: body.amount, mode: "SIMULATED" },
    });
    return result;
  });
}
