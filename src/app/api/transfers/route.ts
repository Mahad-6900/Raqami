
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser, HttpError } from "@/lib/auth";
import { verifyOtpCode } from "@/lib/crypto";
import { audit, enforceRateLimit, handle, parseBody } from "@/lib/http";
import {
  executeTransfer,
  LIMITS,
  serializeTransaction,
  transferFeeMinor,
} from "@/lib/banking";
import { findBank } from "@/lib/banks";
import { assertWithinLimits, remainingLimits } from "@/lib/limits";
import { evaluateTransactionRisk } from "@/lib/risk";
import { parseAmountToMinor } from "@/lib/utils";

const schema = z.object({
  bankCode: z.string().min(1, "Choose a bank or wallet."),
  accountNumber: z.string().min(5, "Enter the receiver account number."),
  accountTitle: z.string().min(3, "Enter the account title."),
  amount: z.string().min(1, "Enter an amount."),
  purpose: z.string().min(3, "Choose a purpose."),
  pin: z.string().regex(/^\d{4}$/, "Enter your 4 digit transaction PIN."),
  otp: z.string().optional(),
  saveBeneficiary: z.boolean().optional().default(false),
  idempotencyKey: z.string().min(8, "Missing idempotency key."),
});

export async function GET() {
  return handle(async () => {
    const user = await requireUser();

    const [transfers, usage] = await Promise.all([
      prisma.transaction.findMany({
        where: { userId: user.id, type: "TRANSFER" },
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
      remainingLimits(user.id),
    ]);

    return {
      transfers: transfers.map(serializeTransaction),
      limits: {
        minMinor: LIMITS.minTransferMinor.toString(),
        maxMinor: LIMITS.maxTransferMinor.toString(),
        otpThresholdMinor: LIMITS.otpThresholdMinor.toString(),
        bankFeeMinor: LIMITS.bankFeeMinor.toString(),
      },
      usage,
    };
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser();

    await enforceRateLimit("transfer", 20);

    const body = await parseBody(request, schema);

    const amountMinor = parseAmountToMinor(body.amount);

    const bank = findBank(body.bankCode);
    if (!bank) {
      throw new HttpError(400, "Choose a valid bank or wallet.");
    }

    const channel =
      bank.code === "RAQAMI"
        ? "WALLET"
        : bank.kind === "WALLET"
          ? "WALLET_PROVIDER"
          : "BANK";

    // High-value transfers require a valid, unused OTP.
    let otpId: string | null = null;

    if (amountMinor >= LIMITS.otpThresholdMinor) {
      if (!body.otp) {
        throw new HttpError(428, "A one-time code is required for this amount.");
      }

      const otp = await prisma.otpRecord.findFirst({
        where: {
          userId: user.id,
          purpose: "TRANSFER",
          consumedAt: null,
          expiresAt: { gt: new Date() },
          attempts: { lt: 5 },
        },
        orderBy: { createdAt: "desc" },
      });

      if (!otp) {
        throw new HttpError(
          400,
          "Request a new one-time code. The previous code may have expired or reached its attempt limit."
        );
      }

      if (!verifyOtpCode(body.otp, user.id, otp.codeHash)) {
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

        throw new HttpError(400, "The one-time code is not correct.");
      }

      otpId = otp.id;
    }

    const limitChannel = channel === "BANK" ? "BANK" : "WALLET";

    await assertWithinLimits(
      user.id,
      limitChannel,
      amountMinor + transferFeeMinor(channel)
    );

    // Consume OTP only once, immediately before transfer execution.
    if (otpId) {
      const consumed = await prisma.otpRecord.updateMany({
        where: {
          id: otpId,
          userId: user.id,
          purpose: "TRANSFER",
          consumedAt: null,
          expiresAt: { gt: new Date() },
          attempts: { lt: 5 },
        },
        data: {
          consumedAt: new Date(),
        },
      });

      if (consumed.count !== 1) {
        throw new HttpError(
          400,
          "The one-time code has expired or already been used. Request a new code."
        );
      }
    }

    const result = await executeTransfer({
      userId: user.id,
      amountMinor,
      pin: body.pin,
      purpose: body.purpose,
      idempotencyKey: body.idempotencyKey,
      channel,
      bankCode: bank.code,
      accountNumber: body.accountNumber,
      accountTitle: body.accountTitle,
      saveBeneficiary: body.saveBeneficiary,
    });

    const transaction = await prisma.transaction.findUnique({
      where: { reference: result.reference },
    });

    if (transaction) {
      await evaluateTransactionRisk({
        transactionId: transaction.id,
        reference: transaction.reference,
        userId: user.id,
        amountMinor: transaction.amountMinor,
      }).catch((error) => console.error("[risk]", error));
    }

    await audit({
      actorId: user.id,
      actorEmail: user.email,
      action: "TRANSFER_CREATED",
      entity: "Transaction",
      entityId: result.reference,
      metadata: {
        channel,
        amountMinor: result.amountMinor,
        feeMinor: transferFeeMinor(channel).toString(),
        bank: bank.code,
      },
    });

    return result;
  });
}
