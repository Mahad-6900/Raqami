import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { audit, handle, parseBody } from "@/lib/http";
import { listRiskFlags } from "@/lib/risk";

export async function GET(request: Request) {
  return handle(async () => {
    await requireAdmin();
    const url = new URL(request.url);
    return listRiskFlags({
      status: url.searchParams.get("status") ?? "ALL",
      q: url.searchParams.get("q") ?? undefined,
      page: Number(url.searchParams.get("page") ?? 1),
    });
  });
}

const schema = z.object({
  id: z.string().min(1),
  status: z.enum(["OPEN", "REVIEWED", "CLEARED", "CONFIRMED"]),
  note: z.string().max(500).optional(),
});

export async function PATCH(request: Request) {
  return handle(async () => {
    const admin = await requireAdmin();
    const body = await parseBody(request, schema);
    const existing = await prisma.riskFlag.findUnique({ where: { id: body.id } });
    if (!existing) throw new Error("Risk flag not found.");

    const flag = await prisma.riskFlag.update({
      where: { id: body.id },
      data: {
        status: body.status,
        note: body.note ?? existing.note,
        reviewedBy: admin.email,
        reviewedAt: new Date(),
      },
    });

    await audit({
      actorId: admin.id,
      actorEmail: admin.email,
      action: `RISK_FLAG_${body.status}`,
      entity: "RiskFlag",
      entityId: flag.id,
      metadata: { rule: flag.rule, reference: flag.reference },
    });

    return { id: flag.id, status: flag.status };
  });
}
