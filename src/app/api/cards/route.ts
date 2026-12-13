import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { audit, enforceRateLimit, handle, parseBody } from "@/lib/http";
import { CARD_TIERS } from "@/lib/banks";
import { reference } from "@/lib/utils";

const applySchema = z.object({
  fullName: z.string().min(3, "Enter the cardholder name."),
  deliveryAddress: z.string().min(8, "Enter a delivery address."),
  city: z.string().min(2, "Enter a city."),
  postalCode: z.string().min(4, "Enter a postal code."),
  contactNumber: z.string().min(10, "Enter a contact number."),
  cardType: z.enum(["VIRTUAL", "PHYSICAL"]),
  tier: z.enum(["CLASSIC", "GOLD", "PLATINUM"]),
});

export async function GET() {
  return handle(async () => {
    const user = await requireUser();
    const [cards, applications] = await Promise.all([
      prisma.debitCard.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: "desc" },
        include: { cardTransactions: { orderBy: { createdAt: "desc" }, take: 8 } },
      }),
      prisma.cardApplication.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    return {
      cards: cards.map((c) => ({
        id: c.id,
        holderName: c.holderName,
        maskedNumber: c.maskedNumber,
        last4: c.last4,
        expiryMonth: c.expiryMonth,
        expiryYear: c.expiryYear,
        network: c.network,
        cardType: c.cardType,
        tier: c.tier,
        status: c.status,
        dailyLimitMinor: c.dailyLimitMinor.toString(),
        monthlyLimitMinor: c.monthlyLimitMinor.toString(),
        onlinePayments: c.onlinePayments,
        internationalPayments: c.internationalPayments,
        contactless: c.contactless,
        createdAt: c.createdAt.toISOString(),
        transactions: c.cardTransactions.map((t) => ({
          id: t.id,
          merchant: t.merchant,
          amountMinor: t.amountMinor.toString(),
          status: t.status,
          createdAt: t.createdAt.toISOString(),
        })),
      })),
      applications: applications.map((a) => ({
        id: a.id,
        reference: a.reference,
        fullName: a.fullName,
        city: a.city,
        deliveryAddress: a.deliveryAddress,
        postalCode: a.postalCode,
        contactNumber: a.contactNumber,
        cardType: a.cardType,
        tier: a.tier,
        status: a.status,
        reviewNote: a.reviewNote,
        createdAt: a.createdAt.toISOString(),
      })),
      tiers: CARD_TIERS,
      demoData: false,
    };
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser();
    await enforceRateLimit("card-apply", 5);
    const body = await parseBody(request, applySchema);

    const openApplication = await prisma.cardApplication.findFirst({
      where: {
        userId: user.id,
        status: { in: ["SUBMITTED", "UNDER_REVIEW", "APPROVED", "DISPATCHED"] },
      },
    });
    if (openApplication) {
      throw new Error("You already have a card application in progress.");
    }

    const application = await prisma.cardApplication.create({
      data: {
        userId: user.id,
        reference: `CARD-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
        fullName: body.fullName,
        deliveryAddress: body.deliveryAddress,
        city: body.city,
        postalCode: body.postalCode,
        contactNumber: body.contactNumber,
        cardType: body.cardType,
        tier: body.tier,
        status: "SUBMITTED",
      },
    });

    await prisma.notification.create({
      data: {
        userId: user.id,
        type: "CARD",
        title: "Card application submitted",
        body: `Your ${body.tier.toLowerCase()} ${body.cardType.toLowerCase()} card application ${application.reference} is submitted for review.`,
      },
    });

    await audit({
      actorId: user.id,
      actorEmail: user.email,
      action: "CARD_APPLICATION_CREATED",
      entity: "CardApplication",
      entityId: application.id,
      metadata: { tier: body.tier, cardType: body.cardType },
    });

    return { applicationId: application.id, reference: application.reference, status: application.status };
  });
}
