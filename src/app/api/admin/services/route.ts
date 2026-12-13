import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin, HttpError } from "@/lib/auth";
import { audit, handle, parseBody } from "@/lib/http";
import { parseAmountToMinor } from "@/lib/utils";

export async function GET() {
  return handle(async () => {
    await requireAdmin();
    const [agents, merchants, qrPayments, tickets, campaigns, schedules, cashRequests] =
      await Promise.all([
        prisma.agent.findMany({
          include: { user: { select: { fullName: true, email: true } } },
          orderBy: { createdAt: "desc" },
          take: 30,
        }),
        prisma.merchant.findMany({
          include: { user: { select: { fullName: true, email: true } } },
          orderBy: { createdAt: "desc" },
          take: 30,
        }),
        prisma.qrPayment.findMany({ orderBy: { createdAt: "desc" }, take: 20 }),
        prisma.supportTicket.findMany({
          include: { user: { select: { fullName: true, email: true } } },
          orderBy: { updatedAt: "desc" },
          take: 25,
        }),
        prisma.campaign.findMany({ orderBy: { createdAt: "desc" }, take: 20 }),
        prisma.scheduledPayment.findMany({ orderBy: { createdAt: "desc" }, take: 20 }),
        prisma.cashRequest.findMany({
          include: {
            customer: { select: { fullName: true } },
            agent: { select: { businessName: true } },
          },
          orderBy: { createdAt: "desc" },
          take: 25,
        }),
      ]);

    return {
      stats: {
        activeAgents: agents.filter((a) => a.status === "ACTIVE").length,
        activeMerchants: merchants.filter((m) => m.status === "ACTIVE").length,
        qrVolumeMinor: qrPayments.reduce((sum, p) => sum + p.amountMinor, 0n).toString(),
        openTickets: tickets.filter((t) => ["OPEN", "IN_PROGRESS"].includes(t.status)).length,
        activeCampaigns: campaigns.filter((c) => c.status === "ACTIVE").length,
        pendingCash: cashRequests.filter((c) => c.status === "PENDING").length,
      },
      agents: agents.map((a) => ({
        id: a.id,
        agentCode: a.agentCode,
        businessName: a.businessName,
        city: a.city,
        area: a.area,
        status: a.status,
        cashBalanceMinor: a.cashBalanceMinor.toString(),
        dailyLimitMinor: a.dailyLimitMinor.toString(),
        commissionBps: a.commissionBps,
        user: a.user,
      })),
      merchants: merchants.map((m) => ({
        id: m.id,
        businessName: m.businessName,
        category: m.category,
        city: m.city,
        status: m.status,
        qrCode: m.qrCode,
        user: m.user,
      })),
      qrPayments: qrPayments.map((p) => ({
        id: p.id,
        reference: p.reference,
        amountMinor: p.amountMinor.toString(),
        status: p.status,
        createdAt: p.createdAt.toISOString(),
      })),
      tickets: tickets.map((t) => ({
        id: t.id,
        reference: t.reference,
        subject: t.subject,
        category: t.category,
        status: t.status,
        priority: t.priority,
        assignedTo: t.assignedTo,
        customer: t.user.fullName,
        email: t.user.email,
        updatedAt: t.updatedAt.toISOString(),
      })),
      campaigns: campaigns.map((c) => ({
        id: c.id,
        code: c.code,
        title: c.title,
        kind: c.kind,
        status: c.status,
        rewardPoints: c.rewardPoints,
        cashbackMinor: c.cashbackMinor.toString(),
        startsAt: c.startsAt.toISOString(),
        endsAt: c.endsAt.toISOString(),
      })),
      schedules: schedules.map((s) => ({
        id: s.id,
        type: s.type,
        frequency: s.frequency,
        amountMinor: s.amountMinor.toString(),
        status: s.status,
        nextRunAt: s.nextRunAt.toISOString(),
        failureReason: s.failureReason,
      })),
      cashRequests: cashRequests.map((c) => ({
        id: c.id,
        reference: c.reference,
        type: c.type,
        amountMinor: c.amountMinor.toString(),
        status: c.status,
        customer: c.customer.fullName,
        agent: c.agent?.businessName ?? null,
        createdAt: c.createdAt.toISOString(),
      })),
    };
  });
}

const campaignSchema = z.object({
  code: z.string().min(3, "Enter a campaign code."),
  title: z.string().min(3, "Enter a title."),
  description: z.string().min(5, "Enter a description."),
  kind: z.enum(["CASHBACK", "POINTS"]),
  rewardPoints: z.number().int().min(0).default(0),
  cashback: z.string().default("0"),
  startsAt: z.string(),
  endsAt: z.string(),
  status: z.enum(["DRAFT", "ACTIVE", "PAUSED", "ENDED"]).default("ACTIVE"),
  maxRedemptions: z.number().int().min(1).default(1000),
  perUserLimit: z.number().int().min(1).default(1),
});

export async function POST(request: Request) {
  return handle(async () => {
    const admin = await requireAdmin();
    const body = await parseBody(request, campaignSchema);
    if (new Date(body.endsAt) <= new Date(body.startsAt)) {
      throw new HttpError(400, "The end date must be after the start date.");
    }
    const campaign = await prisma.campaign.create({
      data: {
        code: body.code.toUpperCase(),
        title: body.title,
        description: body.description,
        kind: body.kind,
        rewardPoints: body.rewardPoints,
        cashbackMinor: parseAmountToMinor(body.cashback),
        startsAt: new Date(body.startsAt),
        endsAt: new Date(body.endsAt),
        status: body.status,
        maxRedemptions: body.maxRedemptions,
        perUserLimit: body.perUserLimit,
      },
    });
    await audit({
      actorId: admin.id,
      actorEmail: admin.email,
      action: "CAMPAIGN_CREATED",
      entity: "Campaign",
      entityId: campaign.id,
      metadata: { code: campaign.code },
    });
    return { id: campaign.id, status: campaign.status };
  });
}

const updateSchema = z.discriminatedUnion("entity", [
  z.object({
    entity: z.literal("AGENT"),
    id: z.string(),
    status: z.enum(["PENDING", "ACTIVE", "SUSPENDED"]),
  }),
  z.object({
    entity: z.literal("MERCHANT"),
    id: z.string(),
    status: z.enum(["PENDING", "ACTIVE", "SUSPENDED"]),
  }),
  z.object({
    entity: z.literal("TICKET"),
    id: z.string(),
    status: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"]).optional(),
    assignedTo: z.string().optional(),
    resolutionNote: z.string().optional(),
  }),
  z.object({
    entity: z.literal("CAMPAIGN"),
    id: z.string(),
    status: z.enum(["DRAFT", "ACTIVE", "PAUSED", "ENDED"]),
  }),
]);

export async function PATCH(request: Request) {
  return handle(async () => {
    const admin = await requireAdmin();
    const body = await parseBody(request, updateSchema);

    if (body.entity === "AGENT") {
      const agent = await prisma.agent.update({ where: { id: body.id }, data: { status: body.status } });
      await audit({
        actorId: admin.id,
        actorEmail: admin.email,
        action: "AGENT_STATUS_UPDATED",
        entity: "Agent",
        entityId: agent.id,
        metadata: { status: body.status },
      });
      return { id: agent.id, status: agent.status };
    }
    if (body.entity === "MERCHANT") {
      const merchant = await prisma.merchant.update({
        where: { id: body.id },
        data: { status: body.status },
      });
      await audit({
        actorId: admin.id,
        actorEmail: admin.email,
        action: "MERCHANT_STATUS_UPDATED",
        entity: "Merchant",
        entityId: merchant.id,
        metadata: { status: body.status },
      });
      return { id: merchant.id, status: merchant.status };
    }
    if (body.entity === "CAMPAIGN") {
      const campaign = await prisma.campaign.update({
        where: { id: body.id },
        data: { status: body.status },
      });
      await audit({
        actorId: admin.id,
        actorEmail: admin.email,
        action: "CAMPAIGN_STATUS_UPDATED",
        entity: "Campaign",
        entityId: campaign.id,
        metadata: { status: body.status },
      });
      return { id: campaign.id, status: campaign.status };
    }

    const ticket = await prisma.supportTicket.update({
      where: { id: body.id },
      data: {
        ...(body.status ? { status: body.status } : {}),
        ...(body.assignedTo !== undefined ? { assignedTo: body.assignedTo } : {}),
        ...(body.resolutionNote !== undefined ? { resolutionNote: body.resolutionNote } : {}),
      },
    });
    if (body.status === "RESOLVED" || body.status === "CLOSED") {
      await prisma.notification.create({
        data: {
          userId: ticket.userId,
          type: "INFO",
          title: "Support ticket updated",
          body: `Ticket ${ticket.reference} is now ${ticket.status.toLowerCase().replace("_", " ")}.`,
        },
      });
    }
    await audit({
      actorId: admin.id,
      actorEmail: admin.email,
      action: "SUPPORT_TICKET_UPDATED",
      entity: "SupportTicket",
      entityId: ticket.id,
      metadata: { status: ticket.status },
    });
    return { id: ticket.id, status: ticket.status };
  });
}
