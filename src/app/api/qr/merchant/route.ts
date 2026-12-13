import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { audit, handle, parseBody } from "@/lib/http";
import { reference } from "@/lib/utils";

const schema = z.object({
  businessName: z.string().min(2, "Enter the business name."),
  category: z.string().min(2),
  city: z.string().min(2),
  address: z.string().optional(),
  phone: z.string().optional(),
});

export async function GET() {
  return handle(async () => {
    const user = await requireUser();
    const merchant = await prisma.merchant.findUnique({ where: { userId: user.id } });
    if (!merchant) return { merchant: null, sales: null };
    const payments = await prisma.qrPayment.findMany({
      where: { merchantId: merchant.id },
      orderBy: { createdAt: "desc" },
      take: 25,
    });
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const monthStart = new Date(todayStart.getFullYear(), todayStart.getMonth(), 1);
    const completed = payments.filter((p) => p.status === "COMPLETED");
    const today = completed.filter((p) => p.createdAt >= todayStart).reduce((s, p) => s + p.amountMinor, 0n);
    const month = completed.filter((p) => p.createdAt >= monthStart).reduce((s, p) => s + p.amountMinor, 0n);
    return {
      merchant: {
        id: merchant.id,
        businessName: merchant.businessName,
        category: merchant.category,
        city: merchant.city,
        status: merchant.status,
        qrCode: merchant.qrCode,
        payload: `raqami://pay?to=${merchant.qrCode}&name=${encodeURIComponent(merchant.businessName)}`,
      },
      sales: {
        todayMinor: today.toString(),
        monthMinor: month.toString(),
        count: completed.length,
        payments: payments.map((p) => ({
          id: p.id,
          reference: p.reference,
          amountMinor: p.amountMinor.toString(),
          status: p.status,
          createdAt: p.createdAt.toISOString(),
        })),
      },
    };
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser();
    const body = await parseBody(request, schema);
    const qrCode = `MER-${reference("").replace(/^-/, "")}`;

    const merchant = await prisma.merchant.upsert({
      where: { userId: user.id },
      update: {
        businessName: body.businessName,
        category: body.category,
        city: body.city,
        address: body.address ?? null,
        phone: body.phone ?? null,
      },
      create: {
        userId: user.id,
        businessName: body.businessName,
        category: body.category,
        city: body.city,
        address: body.address ?? null,
        phone: body.phone ?? null,
        qrCode,
        status: "ACTIVE",
      },
    });

    await audit({
      actorId: user.id,
      actorEmail: user.email,
      action: "MERCHANT_PROFILE_SAVED",
      entity: "Merchant",
      entityId: merchant.id,
    });
    return {
      id: merchant.id,
      businessName: merchant.businessName,
      status: merchant.status,
      qrCode: merchant.qrCode,
      payload: `raqami://pay?to=${merchant.qrCode}&name=${encodeURIComponent(merchant.businessName)}`,
    };
  });
}
