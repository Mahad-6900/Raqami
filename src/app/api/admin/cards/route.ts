import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { audit, handle, parseBody } from "@/lib/http";
import { CARD_TIERS, type CardTier } from "@/lib/banks";

export async function GET() {
  return handle(async () => {
    await requireAdmin();
    const [applications, cards] = await Promise.all([
      prisma.cardApplication.findMany({
        include: { user: { select: { fullName: true, email: true } } },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      prisma.debitCard.findMany({
        include: { user: { select: { fullName: true, email: true } } },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
    ]);

    return {
      applications: applications.map((a) => ({
        id: a.id,
        reference: a.reference,
        customer: a.user.fullName,
        email: a.user.email,
        fullName: a.fullName,
        city: a.city,
        contactNumber: a.contactNumber,
        deliveryAddress: a.deliveryAddress,
        postalCode: a.postalCode,
        cardType: a.cardType,
        tier: a.tier,
        status: a.status,
        reviewNote: a.reviewNote,
        createdAt: a.createdAt.toISOString(),
      })),
      cards: cards.map((c) => ({
        id: c.id,
        customer: c.user.fullName,
        email: c.user.email,
        maskedNumber: c.maskedNumber,
        tier: c.tier,
        cardType: c.cardType,
        status: c.status,
        network: c.network,
        createdAt: c.createdAt.toISOString(),
      })),
    };
  });
}

const schema = z.object({
  applicationId: z.string(),
  status: z.enum(["SUBMITTED", "UNDER_REVIEW", "APPROVED", "REJECTED", "DISPATCHED", "DELIVERED"]),
  note: z.string().optional(),
});

export async function PATCH(request: Request) {
  return handle(async () => {
    const admin = await requireAdmin();
    const body = await parseBody(request, schema);

    const application = await prisma.cardApplication.findUnique({
      where: { id: body.applicationId },
      include: { user: true },
    });
    if (!application) throw new Error("Card application not found.");

    if (body.status === "APPROVED" && !application.cardId) {
      const tier = application.tier as CardTier;
      const limits = CARD_TIERS[tier] ?? CARD_TIERS.CLASSIC;
      const last4 = String(Math.floor(1000 + Math.random() * 9000));

      const result = await prisma.$transaction(async (tx) => {
        const card = await tx.debitCard.create({
          data: {
            userId: application.userId,
            holderName: application.fullName.toUpperCase(),
            last4,
            maskedNumber: `•••• •••• •••• ${last4}`,
            expiryMonth: new Date().getMonth() + 1,
            expiryYear: new Date().getFullYear() + 4,
            network: "VISA",
            cardType: application.cardType,
            tier: application.tier,
            status: application.cardType === "VIRTUAL" ? "ACTIVE" : "PENDING",
            dailyLimitMinor: BigInt(limits.dailyLimit) * 100n,
            monthlyLimitMinor: BigInt(limits.monthlyLimit) * 100n,
          },
        });
        return tx.cardApplication.update({
          where: { id: body.applicationId },
          data: { status: body.status, cardId: card.id, reviewNote: body.note ?? null },
        });
      });

      await prisma.notification.create({
        data: {
          userId: application.userId,
          type: "CARD",
          title: "Card application approved",
          body: `Your ${application.tier.toLowerCase()} card ending ${last4} is approved and will be dispatched.`,
        },
      });

      await audit({
        actorId: admin.id,
        actorEmail: admin.email,
        action: "CARD_APPLICATION_APPROVED",
        entity: "CardApplication",
        entityId: application.id,
        metadata: { last4 },
      });

      return { status: result.status };
    }

    const updated = await prisma.cardApplication.update({
      where: { id: body.applicationId },
      data: { status: body.status, reviewNote: body.note ?? null },
    });

    await prisma.notification.create({
      data: {
        userId: application.userId,
        type: "CARD",
        title: `Card application ${body.status.toLowerCase().replace("_", " ")}`,
        body: `Application ${application.reference} is now ${body.status.replace("_", " ").toLowerCase()}.${
          body.note ? ` Note: ${body.note}` : ""
        }`,
      },
    });

    await audit({
      actorId: admin.id,
      actorEmail: admin.email,
      action: `CARD_APPLICATION_${body.status}`,
      entity: "CardApplication",
      entityId: application.id,
    });

    return { status: updated.status };
  });
}
