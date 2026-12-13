
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { verifyOtpCode } from "@/lib/crypto";
import { createSession, HttpError } from "@/lib/auth";
import { audit, enforceRateLimit, handle, parseBody } from "@/lib/http";

const schema = z.object({
  email: z.string().email(),
  code: z.string().length(6, "Enter the 6 digit code."),
});

export async function POST(request: Request) {
  return handle(async () => {
    await enforceRateLimit("2fa", 15);

    const body = await parseBody(request, schema);

    const user = await prisma.user.findUnique({
      where: { email: body.email.toLowerCase() },
    });

    if (!user) {
      throw new HttpError(401, "Verification failed.");
    }

    const now = new Date();

    const otp = await prisma.otpRecord.findFirst({
      where: {
        userId: user.id,
        purpose: "LOGIN",
        consumedAt: null,
        expiresAt: { gt: now },
        attempts: { lt: 5 },
      },
      orderBy: { createdAt: "desc" },
    });

    if (!otp) {
      throw new HttpError(400, "No active code. Request a new one.");
    }

    if (!verifyOtpCode(body.code, user.id, otp.codeHash)) {
      const updated = await prisma.otpRecord.updateMany({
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

      if (updated.count === 0) {
        throw new HttpError(
          429,
          "Too many attempts. Request a new code."
        );
      }

      throw new HttpError(400, "The verification code is not correct.");
    }

    const consumed = await prisma.otpRecord.updateMany({
      where: {
        id: otp.id,
        consumedAt: null,
        expiresAt: { gt: new Date() },
        attempts: { lt: 5 },
      },
      data: {
        consumedAt: new Date(),
      },
    });

    if (consumed.count === 0) {
      throw new HttpError(
        400,
        "This verification code has expired or was already used."
      );
    }

    await createSession(user);

    await audit({
      actorId: user.id,
      actorEmail: user.email,
      action: "LOGIN_2FA",
      entity: "User",
      entityId: user.id,
    });

    return {
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
      },
    };
  });
}
