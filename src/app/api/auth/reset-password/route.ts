
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashPassword, verifyOtpCode } from "@/lib/crypto";
import { HttpError } from "@/lib/auth";
import { audit, enforceRateLimit, handle, parseBody } from "@/lib/http";

const schema = z.object({
  email: z.string().email(),
  code: z.string().length(6, "Enter the 6 digit code."),
  password: z.string().min(8, "Password must be at least 8 characters."),
});

export async function POST(request: Request) {
  return handle(async () => {
    await enforceRateLimit("reset", 6);

    const body = await parseBody(request, schema);

    const user = await prisma.user.findUnique({
      where: { email: body.email.toLowerCase() },
    });

    if (!user) {
      throw new HttpError(400, "Invalid reset request.");
    }

    const otp = await prisma.otpRecord.findFirst({
      where: {
        userId: user.id,
        purpose: "RESET",
        consumedAt: null,
        expiresAt: { gt: new Date() },
        attempts: { lt: 5 },
      },
      orderBy: { createdAt: "desc" },
    });

    if (!otp) {
      throw new HttpError(
        400,
        "The reset code has expired or reached its attempt limit. Request a new one."
      );
    }

    if (!verifyOtpCode(body.code, user.id, otp.codeHash)) {
      await prisma.otpRecord.updateMany({
        where: {
          id: otp.id,
          consumedAt: null,
          expiresAt: { gt: new Date() },
          attempts: { lt: 5 },
        },
        data: {
          attempts: { increment: 1 },
        },
      });

      throw new HttpError(400, "The reset code is not correct.");
    }

    const now = new Date();
    const passwordHash = hashPassword(body.password);

    await prisma.$transaction(async (tx) => {
      const consumed = await tx.otpRecord.updateMany({
        where: {
          id: otp.id,
          userId: user.id,
          purpose: "RESET",
          consumedAt: null,
          expiresAt: { gt: now },
          attempts: { lt: 5 },
        },
        data: {
          consumedAt: now,
        },
      });

      if (consumed.count !== 1) {
        throw new HttpError(
          400,
          "The reset code has expired or already been used. Request a new one."
        );
      }

      await tx.user.update({
        where: { id: user.id },
        data: { passwordHash },
      });

      await tx.session.updateMany({
        where: {
          userId: user.id,
          revokedAt: null,
        },
        data: { revokedAt: now },
      });
    });

    await audit({
      actorId: user.id,
      actorEmail: user.email,
      action: "PASSWORD_RESET",
      entity: "User",
      entityId: user.id,
    });

    return { reset: true };
  });
}
