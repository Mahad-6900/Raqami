import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser, HttpError } from "@/lib/auth";
import { handle, parseBody } from "@/lib/http";
import { addTicketMessage } from "@/lib/services";

export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const ticket = await prisma.supportTicket.findFirst({
      where: user.role === "ADMIN" ? { id } : { id, userId: user.id },
      include: { messages: { orderBy: { createdAt: "asc" } } },
    });
    if (!ticket) throw new HttpError(404, "Ticket not found.");
    return {
      id: ticket.id,
      reference: ticket.reference,
      subject: ticket.subject,
      description: ticket.description,
      category: ticket.category,
      status: ticket.status,
      priority: ticket.priority,
      resolutionNote: ticket.resolutionNote,
      messages: ticket.messages.map((m) => ({
        id: m.id,
        body: m.body,
        authorRole: m.authorRole,
        createdAt: m.createdAt.toISOString(),
      })),
    };
  });
}

const schema = z.object({ body: z.string().min(1, "Write a message.") });

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const body = await parseBody(request, schema);
    return addTicketMessage({
      ticketId: id,
      userId: user.id,
      body: body.body,
      staff: user.role === "ADMIN",
    });
  });
}
