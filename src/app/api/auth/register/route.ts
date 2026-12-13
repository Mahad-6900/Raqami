
import { randomInt } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashPassword, hashPin, hashOtp, sixDigitCode } from "@/lib/crypto";
import { createSession, HttpError } from "@/lib/auth";
import { audit, enforceRateLimit, handle, parseBody } from "@/lib/http";
import { ensureChartOfAccounts, ensureWalletLedgerAccount } from "@/lib/ledger";

const schema = z.object({
  fullName: z.string().min(3, "Enter your full name.").max(80),
  email: z.string().email("Enter a valid email address."),
  phone: z.string().min(10, "Enter a valid mobile number."),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .regex(/[A-Za-z]/, "Password needs a letter.")
    .regex(/[0-9]/, "Password needs a number."),
  pin: z.string().regex(/^\d{4}$/, "Transaction PIN must be 4 digits."),
});

type RegisteredUser = {
  id: string;
  email: string;
  fullName: string;
  role: string;
  wallet: {
    id: string;
    accountNumber: string;
    iban: string;
    balanceMinor: bigint;
  } | null;
};

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

function generateAccountNumber(): string {
  return `0110${randomInt(20_000_000, 99_999_999)}`;
}

function generateIban(): string {
  return `PK36RAQM${randomInt(1_000_000_000, 9_999_999_999)}`;
}

export async function POST(request: Request) {
  return handle(async () => {
    await enforceRateLimit("register", 8);

    const body = await parseBody(request, schema);
    const email = body.email.toLowerCase();

    const existing = await prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existing) {
      throw new HttpError(409, "An account with this email already exists.");
    }

    const code = sixDigitCode();

    let createdUser: RegisteredUser | null = null;

    // Retry only for rare unique-number collisions.
    for (let attempt = 0; attempt < 5; attempt++) {
      const accountNumber = generateAccountNumber();
      const iban = generateIban();

      try {
        createdUser = await prisma.$transaction(async (tx) => {
          const user = await tx.user.create({
            data: {
              email,
              passwordHash: hashPassword(body.password),
              pinHash: hashPin(body.pin),
              fullName: body.fullName,
              phone: body.phone,
              role: "CUSTOMER",
              emailVerified: false,

              profile: {
                create: {},
              },

              kyc: {
                create: {
                  cnic: "",
                  fullName: body.fullName,
                  status: "PENDING",
                },
              },

              wallet: {
                create: {
                  accountNumber,
                  iban,
                  balanceMinor: 0n,
                  availableMinor: 0n,
                  heldMinor: 0n,
                },
              },

              notifications: {
                create: {
                  type: "INFO",
                  title: "Welcome to RAQAMI",
                  body: "Your wallet is open with a zero balance. Add money or receive a transfer to start using it.",
                },
              },
            },
            include: {
              wallet: true,
            },
          });

          if (!user.wallet) {
            throw new Error("Wallet creation failed.");
          }

          await ensureChartOfAccounts(tx);

          await ensureWalletLedgerAccount(
            tx,
            user.wallet.id,
            accountNumber
          );

          await tx.otpRecord.create({
            data: {
              userId: user.id,
              codeHash: hashOtp(code, user.id),
              purpose: "VERIFY_EMAIL",
              expiresAt: new Date(Date.now() + 15 * 60 * 1000),
            },
          });

          return user;
        });

        break;
      } catch (error) {
        if (!isUniqueConstraintError(error)) {
          throw error;
        }

        // A concurrent registration may have used this email.
        const duplicateEmail = await prisma.user.findUnique({
          where: { email },
          select: { id: true },
        });

        if (duplicateEmail) {
          throw new HttpError(
            409,
            "An account with this email already exists."
          );
        }

        if (attempt === 4) {
          throw new HttpError(
            503,
            "Unable to create your account right now. Please try again."
          );
        }
      }
    }

    if (!createdUser || !createdUser.wallet) {
      throw new HttpError(
        503,
        "Unable to create your account right now. Please try again."
      );
    }

    // Session and audit are created after the registration transaction commits.
    await createSession(createdUser);

    await audit({
      actorId: createdUser.id,
      actorEmail: createdUser.email,
      action: "REGISTER",
      entity: "User",
      entityId: createdUser.id,
    });

    return {
      user: {
        id: createdUser.id,
        email: createdUser.email,
        fullName: createdUser.fullName,
        role: createdUser.role,
      },
      accountNumber: createdUser.wallet.accountNumber,
      iban: createdUser.wallet.iban,
      balanceMinor: "0",
    };
  });
}
