import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser, HttpError } from "@/lib/auth";
import { audit, handle, parseBody } from "@/lib/http";

const schema = z.object({ action: z.enum(["PAUSE", "RESUME", "CANCEL"]) });

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const body = await parseBody(request, schema);
    const schedule = await prisma.scheduledPayment.findFirst({ where: { id, userId: user.id } });
    if (!schedule) throw new HttpError(404, "Scheduled payment not found.");
    if (["COMPLETED", "CANCELLED"].includes(schedule.status)) {
      throw new HttpError(400, "This schedule is already finished.");
    }
    const status = body.action === "PAUSE" ? "PAUSED" : body.action === "RESUME" ? "ACTIVE" : "CANCELLED";
    const updated = await prisma.scheduledPayment.update({
      where: { id },
      data: { status, ...(body.action === "RESUME" ? { failureReason: null } : {}) },
    });
    await audit({
      actorId: user.id,
      actorEmail: user.email,
      action: `SCHEDULE_${body.action}`,
      entity: "ScheduledPayment",
      entityId: id,
    });
    return { status: updated.status };
  });
}
