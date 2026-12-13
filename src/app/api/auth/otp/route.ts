
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashOtp, sixDigitCode } from "@/lib/crypto";
import { requireUser } from "@/lib/auth";
import { enforceRateLimit, handle, parseBody } from "@/lib/http";

const schema = z.object({
  purpose: z.enum(["TRANSFER", "VERIFY_EMAIL"]).default("TRANSFER"),
});

/**
 * Issue an OTP.
 * In local development, the code is returned for testing.
 * Production responses never include the OTP.
 */
export async function POST(request: Request) {
  return handle(async () => {
    await enforceRateLimit("otp", 10);

    const user = await requireUser();
    const body = await parseBody(request, schema);

    await prisma.otpRecord.updateMany({
      where: {
        userId: user.id,
        purpose: body.purpose,
        consumedAt: null,
      },
      data: {
        consumedAt: new Date(),
      },
    });

    const code = sixDigitCode();

    await prisma.otpRecord.create({
      data: {
        userId: user.id,
        codeHash: hashOtp(code, user.id),
        purpose: body.purpose,
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      },
    });

    return {
      sent: true,
      devCode: process.env.NODE_ENV === "production" ? undefined : code,
      expiresInSeconds: 300,
    };
  });
}
