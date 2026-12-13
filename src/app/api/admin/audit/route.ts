import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { handle } from "@/lib/http";
import type { Prisma } from "@prisma/client";

export async function GET(request: Request) {
  return handle(async () => {
    await requireAdmin();
    const url = new URL(request.url);
    const q = url.searchParams.get("q")?.trim() ?? "";
    const action = url.searchParams.get("action")?.trim() ?? "";
    const page = Math.max(1, Number(url.searchParams.get("page") ?? 1));
    const pageSize = 20;

    const where: Prisma.AuditLogWhereInput = {
      ...(action ? { action: { contains: action } } : {}),
      ...(q
        ? {
            OR: [
              { actorEmail: { contains: q } },
              { action: { contains: q } },
              { entity: { contains: q } },
              { entityId: { contains: q } },
              { ip: { contains: q } },
            ],
          }
        : {}),
    };

    const [total, rows, actions] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.auditLog.findMany({
        distinct: ["action"],
        select: { action: true },
        orderBy: { action: "asc" },
      }),
    ]);

    return {
      pagination: { page, pageSize, total, pages: Math.max(1, Math.ceil(total / pageSize)) },
      actions: actions.map((a) => a.action),
      logs: rows.map((log) => ({
        id: log.id,
        actorEmail: log.actorEmail,
        action: log.action,
        entity: log.entity,
        entityId: log.entityId,
        ip: log.ip,
        metadata: log.metadata,
        createdAt: log.createdAt.toISOString(),
      })),
    };
  });
}
