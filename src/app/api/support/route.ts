import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { audit, enforceRateLimit, handle, parseBody } from "@/lib/http";
import { createSupportTicket } from "@/lib/services";

const schema = z.object({
  category: z.string().min(2, "Choose a category."),
  subject: z.string().min(3, "Enter a subject."),
  description: z.string().min(10, "Describe the problem."),
  transactionId: z.string().optional(),
  priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]).optional(),
});

export async function GET() {
  return handle(async () => {
    const user = await requireUser();
    const [tickets, transactions] = await Promise.all([
      prisma.supportTicket.findMany({
        where: { userId: user.id },
        include: { messages: { orderBy: { createdAt: "asc" } } },
        orderBy: { updatedAt: "desc" },
        take: 30,
      }),
      prisma.transaction.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: "desc" },
        take: 20,
        select: { id: true, reference: true, description: true, amountMinor: true, createdAt: true },
      }),
    ]);
    return {
      tickets: tickets.map((t) => ({
        id: t.id,
        reference: t.reference,
        category: t.category,
        subject: t.subject,
        description: t.description,
        transactionId: t.transactionId,
        status: t.status,
        priority: t.priority,
        resolutionNote: t.resolutionNote,
        createdAt: t.createdAt.toISOString(),
        updatedAt: t.updatedAt.toISOString(),
        messages: t.messages.map((m) => ({
          id: m.id,
          body: m.body,
          authorRole: m.authorRole,
          createdAt: m.createdAt.toISOString(),
        })),
      })),
      transactions: transactions.map((t) => ({
        id: t.id,
        reference: t.reference,
        description: t.description,
        amountMinor: t.amountMinor.toString(),
        createdAt: t.createdAt.toISOString(),
      })),
    };
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser();
    await enforceRateLimit("support", 10);
    const body = await parseBody(request, schema);
    const ticket = await createSupportTicket({
      userId: user.id,
      category: body.category,
      subject: body.subject,
      description: body.description,
      transactionId: body.transactionId,
      priority: body.priority,
    });
    await audit({
      actorId: user.id,
      actorEmail: user.email,
      action: "SUPPORT_TICKET_CREATED",
      entity: "SupportTicket",
      entityId: ticket.reference,
      metadata: { category: body.category },
    });
    return ticket;
  });
}
