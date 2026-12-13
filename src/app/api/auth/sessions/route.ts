import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/http";

export async function GET() {
  return handle(async () => {
    const user = await requireUser();
    const [sessions, history] = await Promise.all([
      prisma.session.findMany({
        where: { userId: user.id, revokedAt: null, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: "desc" },
      }),
      prisma.loginHistory.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: "desc" },
        take: 12,
      }),
    ]);

    return {
      currentSessionId: user.sessionId,
      devices: sessions.map((s) => ({
        id: s.id,
        userAgent: s.userAgent ?? "Unknown device",
        ip: s.ip,
        createdAt: s.createdAt.toISOString(),
        expiresAt: s.expiresAt.toISOString(),
        current: s.id === user.sessionId,
      })),
      history: history.map((h) => ({
        id: h.id,
        ip: h.ip,
        userAgent: h.userAgent,
        success: h.success,
        createdAt: h.createdAt.toISOString(),
      })),
    };
  });
}
