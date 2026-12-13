
import { performance } from "node:perf_hooks";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { verifyPasswordAsync, hashOtp, sixDigitCode } from "@/lib/crypto";
import { createSession, HttpError, requestMeta } from "@/lib/auth";
import { audit, enforceRateLimit, handle, parseBody } from "@/lib/http";

const schema = z.object({
  email: z.string().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

export async function POST(request: Request) {
  return handle(async () => {
    const started = performance.now();
    const timings: Record<string, number> = {};

    const measure = (name: string, start: number) => {
      timings[name] = Number((performance.now() - start).toFixed(2));
    };

    let step = performance.now();
    await enforceRateLimit("login", 10);
    measure("rateLimitMs", step);

    step = performance.now();
    const body = await parseBody(request, schema);
    measure("parseBodyMs", step);

    step = performance.now();
    const meta = await requestMeta();
    measure("requestMetaMs", step);

    step = performance.now();
    const user = await prisma.user.findUnique({
      where: { email: body.email.toLowerCase() },
    });
    measure("userLookupMs", step);

    step = performance.now();
    const passwordValid = user
      ? await verifyPasswordAsync(body.password, user.passwordHash)
      : false;
    measure("passwordVerificationMs", step);

    if (!user || !passwordValid) {
      if (user) {
        await prisma.loginHistory.create({
          data: {
            userId: user.id,
            ip: meta.ip,
            userAgent: meta.userAgent,
            success: false,
          },
        });
      }

      throw new HttpError(401, "Email or password is incorrect.");
    }

    if (user.status !== "ACTIVE") {
      throw new HttpError(403, "This account is not active. Contact support.");
    }

    if (user.twoFactorEnabled) {
      const code = sixDigitCode();

      await prisma.otpRecord.create({
        data: {
          userId: user.id,
          codeHash: hashOtp(code, user.id),
          purpose: "LOGIN",
          expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        },
      });

      await prisma.notification.create({
        data: {
          userId: user.id,
          type: "SECURITY",
          title: "Two-factor code requested",
          body: "A sign-in verification code was requested for your account.",
        },
      });

      console.info("[RAQAMI PERFORMANCE] Login", {
        ...timings,
        totalMs: Number((performance.now() - started).toFixed(2)),
      });

      return {
        twoFactorRequired: true,
        email: user.email,
        ...(process.env.NODE_ENV !== "production" ? { devCode: code } : {}),
      };
    }

    step = performance.now();
    await createSession(user);
    measure("createSessionMs", step);

    step = performance.now();
    await audit({
      actorId: user.id,
      actorEmail: user.email,
      action: "LOGIN",
      entity: "User",
      entityId: user.id,
    });
    measure("auditMs", step);

    console.info("[RAQAMI PERFORMANCE] Login", {
      ...timings,
      totalMs: Number((performance.now() - started).toFixed(2)),
    });

    return {
      twoFactorRequired: false,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
      },
    };
  });
}
