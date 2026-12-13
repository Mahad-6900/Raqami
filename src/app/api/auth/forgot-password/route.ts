import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashOtp, sixDigitCode } from "@/lib/crypto";
import { enforceRateLimit, handle, parseBody } from "@/lib/http";

const schema = z.object({ email: z.string().email("Enter a valid email address.") });

export async function POST(request: Request) {
  return handle(async () => {
    await enforceRateLimit("forgot", 6);
    const { email } = await parseBody(request, schema);
    const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });

    // Do not reveal whether the account exists.
    if (!user) {
      return { sent: true, message: "If the account exists, a reset code has been sent." };
    }

    const code = sixDigitCode();
    await prisma.otpRecord.create({
      data: {
        userId: user.id,
        codeHash: hashOtp(code, user.id),
        purpose: "RESET",
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      },
    });

    return {
      sent: true,
      message: "If the account exists, a reset code has been sent.",
      // Local development only: no mail gateway is configured, so the code is returned.
      devResetCode: process.env.NODE_ENV === "production" ? undefined : code,
    };
  });
}
