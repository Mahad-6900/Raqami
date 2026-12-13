import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { audit, handle, parseBody } from "@/lib/http";
import { parseAmountToMinor } from "@/lib/utils";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("FREEZE") }),
  z.object({ action: z.literal("UNFREEZE") }),
  z.object({ action: z.literal("BLOCK") }),
  z.object({ action: z.literal("REPLACE") }),
  z.object({
    action: z.literal("SET_LIMITS"),
    dailyLimit: z.string().min(1),
    monthlyLimit: z.string().min(1),
  }),
  z.object({
    action: z.literal("SET_PERMISSIONS"),
    onlinePayments: z.boolean(),
    internationalPayments: z.boolean(),
    contactless: z.boolean(),
  }),
]);

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const body = await parseBody(request, schema);

    const card = await prisma.debitCard.findFirst({ where: { id, userId: user.id } });
    if (!card) throw new Error("Card not found.");
    if (card.status === "BLOCKED" && body.action !== "REPLACE") {
      throw new Error("This card is blocked permanently. Request a replacement.");
    }

    if (body.action === "FREEZE" || body.action === "UNFREEZE") {
      const status = body.action === "FREEZE" ? "FROZEN" : "ACTIVE";
      const updated = await prisma.debitCard.update({ where: { id }, data: { status } });
      await audit({
        actorId: user.id,
        actorEmail: user.email,
        action: `CARD_${body.action}`,
        entity: "DebitCard",
        entityId: id,
      });
      return { status: updated.status };
    }

    if (body.action === "BLOCK") {
      const updated = await prisma.debitCard.update({ where: { id }, data: { status: "BLOCKED" } });
      await prisma.notification.create({
        data: {
          userId: user.id,
          type: "SECURITY",
          title: "Card blocked",
          body: `Card ending ${card.last4} is blocked. A replacement can be requested from card management.`,
        },
      });
      await audit({
        actorId: user.id,
        actorEmail: user.email,
        action: "CARD_BLOCKED",
        entity: "DebitCard",
        entityId: id,
      });
      return { status: updated.status };
    }

    if (body.action === "REPLACE") {
      const replacement = await prisma.$transaction(async (tx) => {
        await tx.debitCard.update({ where: { id }, data: { status: "BLOCKED" } });
        return tx.debitCard.create({
          data: {
            userId: user.id,
            holderName: card.holderName,
            last4: String(Math.floor(1000 + Math.random() * 9000)),
            maskedNumber: `•••• •••• •••• ${Math.floor(1000 + Math.random() * 9000)}`,
            expiryMonth: new Date().getMonth() + 1,
            expiryYear: new Date().getFullYear() + 4,
            network: card.network,
            cardType: card.cardType,
            tier: card.tier,
            status: "ACTIVE",
            dailyLimitMinor: card.dailyLimitMinor,
            monthlyLimitMinor: card.monthlyLimitMinor,
            onlinePayments: card.onlinePayments,
            internationalPayments: card.internationalPayments,
            contactless: card.contactless,
          },
        });
      });
      await prisma.notification.create({
        data: {
          userId: user.id,
          type: "CARD",
          title: "Replacement card issued",
          body: `A replacement card ending ${replacement.last4} is now active. The old card is blocked.`,
        },
      });
      return { replacementId: replacement.id, status: replacement.status };
    }

    if (body.action === "SET_LIMITS") {
      const daily = parseAmountToMinor(body.dailyLimit);
      const monthly = parseAmountToMinor(body.monthlyLimit);
      if (daily < 100n || monthly < daily) {
        throw new Error("Check the limits: the monthly limit must be at least the daily limit.");
      }
      if (daily > 50_000_000n) throw new Error("The daily limit cannot exceed PKR 500,000.");
      const updated = await prisma.debitCard.update({
        where: { id },
        data: { dailyLimitMinor: daily, monthlyLimitMinor: monthly },
      });
      await audit({
        actorId: user.id,
        actorEmail: user.email,
        action: "CARD_LIMITS_UPDATED",
        entity: "DebitCard",
        entityId: id,
        metadata: { daily: daily.toString(), monthly: monthly.toString() },
      });
      return {
        dailyLimitMinor: updated.dailyLimitMinor.toString(),
        monthlyLimitMinor: updated.monthlyLimitMinor.toString(),
      };
    }

    const updated = await prisma.debitCard.update({
      where: { id },
      data: {
        onlinePayments: body.onlinePayments,
        internationalPayments: body.internationalPayments,
        contactless: body.contactless,
      },
    });
    return {
      onlinePayments: updated.onlinePayments,
      internationalPayments: updated.internationalPayments,
      contactless: updated.contactless,
    };
  });
}
