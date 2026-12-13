import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser, HttpError } from "@/lib/auth";
import { audit, enforceRateLimit, handle, parseBody } from "@/lib/http";
import { reference } from "@/lib/utils";

export async function GET() {
  return handle(async () => {
    const user = await requireUser();
    const [wallet, merchant, requests, payments] = await Promise.all([
      prisma.wallet.findUnique({ where: { userId: user.id } }),
      prisma.merchant.findUnique({ where: { userId: user.id } }),
      prisma.qrRequest.findMany({
        where: { userId: user.id, status: "OPEN" },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
      prisma.qrPayment.findMany({
        where: { OR: [{ payerId: user.id }, { payeeId: user.id }] },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
    ]);
    if (!wallet) throw new HttpError(404, "Wallet not found.");

    return {
      accountNumber: wallet.accountNumber,
      payload: `raqami://pay?to=${wallet.accountNumber}&name=${encodeURIComponent(user.fullName)}`,
      merchant: merchant
        ? {
            id: merchant.id,
            businessName: merchant.businessName,
            status: merchant.status,
            qrCode: merchant.qrCode,
            payload: `raqami://pay?to=${merchant.qrCode}&name=${encodeURIComponent(merchant.businessName)}`,
          }
        : null,
      requests: requests.map((r) => ({
        id: r.id,
        code: r.code,
        amountMinor: r.amountMinor?.toString() ?? null,
        note: r.note,
        expiresAt: r.expiresAt.toISOString(),
      })),
      payments: payments.map((p) => ({
        id: p.id,
        reference: p.reference,
        amountMinor: p.amountMinor.toString(),
        feeMinor: p.feeMinor.toString(),
        status: p.status,
        note: p.note,
        createdAt: p.createdAt.toISOString(),
        direction: p.payerId === user.id ? "SENT" : "RECEIVED",
      })),
    };
  });
}

const requestSchema = z.object({
  amount: z.string().optional(),
  note: z.string().max(140).optional(),
});

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser();
    await enforceRateLimit("qr-request", 20);
    const body = await parseBody(request, requestSchema);
    const amountMinor = body.amount
      ? BigInt(Math.round(Number(body.amount.replace(/[^0-9.]/g, "")) * 100))
      : null;
    if (amountMinor !== null && (amountMinor < 100n || amountMinor > 50_000_000n)) {
      throw new HttpError(400, "Enter an amount between PKR 1.00 and PKR 500,000.00.");
    }

    const code = reference("QREQ");
    const qrRequest = await prisma.qrRequest.create({
      data: {
        code,
        userId: user.id,
        amountMinor,
        note: body.note ?? null,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    });
    await audit({
      actorId: user.id,
      actorEmail: user.email,
      action: "QR_REQUEST_CREATED",
      entity: "QrRequest",
      entityId: qrRequest.code,
      metadata: { amountMinor: amountMinor?.toString() ?? null },
    });
    return {
      id: qrRequest.id,
      code: qrRequest.code,
      payload: `raqami://pay?to=${qrRequest.code}`,
      amountMinor: qrRequest.amountMinor?.toString() ?? null,
      expiresAt: qrRequest.expiresAt.toISOString(),
    };
  });
}
