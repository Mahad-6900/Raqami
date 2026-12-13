import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashPassword, verifyPasswordAsync } from "@/lib/crypto";
import { HttpError, requireUser } from "@/lib/auth";
import { audit, enforceRateLimit, handle, parseBody } from "@/lib/http";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("TOGGLE_2FA"), enabled: z.boolean() }),
  z.object({
    action: z.literal("CHANGE_PASSWORD"),
    currentPassword: z.string().min(1),
    newPassword: z.string().min(8, "Password must be at least 8 characters."),
  }),
  z.object({ action: z.literal("FREEZE_ACCOUNT"), reason: z.string().min(3, "Give a reason.") }),
  z.object({ action: z.literal("REVOKE_SESSION"), sessionId: z.string() }),
]);

export async function PATCH(request: Request) {
  return handle(async () => {
    await enforceRateLimit("security", 20);
    const user = await requireUser();
    const body = await parseBody(request, schema);

    if (body.action === "TOGGLE_2FA") {
      await prisma.user.update({
        where: { id: user.id },
        data: { twoFactorEnabled: body.enabled },
      });
      await audit({
        actorId: user.id,
        actorEmail: user.email,
        action: body.enabled ? "2FA_ENABLED" : "2FA_DISABLED",
        entity: "User",
        entityId: user.id,
      });
      return { twoFactorEnabled: body.enabled };
    }

    if (body.action === "CHANGE_PASSWORD") {
      const record = await prisma.user.findUnique({ where: { id: user.id } });
      if (!record || !(await verifyPasswordAsync(body.currentPassword, record.passwordHash))) {
        throw new HttpError(400, "Current password is not correct.");
      }
      await prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: hashPassword(body.newPassword) },
      });
      await audit({
        actorId: user.id,
        actorEmail: user.email,
        action: "PASSWORD_CHANGED",
        entity: "User",
        entityId: user.id,
      });
      return { changed: true };
    }

    if (body.action === "REVOKE_SESSION") {
      if (body.sessionId === user.sessionId) {
        throw new HttpError(400, "You cannot revoke the session you are using.");
      }
      await prisma.session.updateMany({
        where: { id: body.sessionId, userId: user.id },
        data: { revokedAt: new Date() },
      });
      return { revoked: true };
    }

    const wallet = await prisma.wallet.update({
      where: { userId: user.id },
      data: { status: "FROZEN" },
    });
    await prisma.notification.create({
      data: {
        userId: user.id,
        type: "SECURITY",
        title: "Freeze request received",
        body: `Your account is frozen. Reason: ${body.reason}. Contact support to unfreeze.`,
      },
    });
    await audit({
      actorId: user.id,
      actorEmail: user.email,
      action: "ACCOUNT_FREEZE_REQUESTED",
      entity: "Wallet",
      entityId: wallet.id,
      metadata: { reason: body.reason },
    });
    return { status: wallet.status };
  });
}
