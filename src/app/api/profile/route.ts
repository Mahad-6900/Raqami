import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { audit, handle, parseBody } from "@/lib/http";

export async function GET() {
  return handle(async () => {
    const user = await requireUser();
    const record = await prisma.user.findUnique({
      where: { id: user.id },
      include: { profile: true, kyc: true, wallet: true },
    });
    if (!record) throw new Error("Customer not found.");

    const recent = await prisma.transaction.findMany({
      where: { userId: user.id, status: "COMPLETED" },
      orderBy: { createdAt: "desc" },
      take: 6,
    });

    return {
      user: {
        fullName: record.fullName,
        email: record.email,
        phone: record.phone,
        avatarUrl: record.avatarUrl,
        emailVerified: record.emailVerified,
        twoFactorEnabled: record.twoFactorEnabled,
        createdAt: record.createdAt.toISOString(),
      },
      profile: record.profile
        ? {
            cnic: record.profile.cnic,
            dob: record.profile.dob,
            address: record.profile.address,
            city: record.profile.city,
            country: record.profile.country,
            occupation: record.profile.occupation,
            monthlyIncomeMinor: record.profile.monthlyIncomeMinor.toString(),
          }
        : null,
      kyc: record.kyc
        ? {
            status: record.kyc.status,
            cnic: record.kyc.cnic,
            fullName: record.kyc.fullName,
            dob: record.kyc.dob,
            address: record.kyc.address,
            reviewNote: record.kyc.reviewNote,
            submittedAt: record.kyc.submittedAt.toISOString(),
          }
        : null,
      wallet: record.wallet
        ? {
            accountNumber: record.wallet.accountNumber,
            iban: record.wallet.iban,
            currency: record.wallet.currency,
            status: record.wallet.status,
            balanceMinor: record.wallet.balanceMinor.toString(),
          }
        : null,
      statements: recent.map((t) => ({
        reference: t.reference,
        date: t.createdAt.toISOString(),
        description: t.description,
        amountMinor: t.amountMinor.toString(),
        direction: t.direction,
      })),
      demoData: false,
    };
  });
}

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("UPDATE_PROFILE"),
    fullName: z.string().min(3),
    phone: z.string().min(10),
    city: z.string().optional(),
    address: z.string().optional(),
    occupation: z.string().optional(),
  }),
  z.object({
    action: z.literal("SUBMIT_KYC"),
    cnic: z
      .string()
      .regex(/^\d{5}-\d{7}-\d$/, "Use the CNIC format 42101-1234567-1."),
    dob: z.string().min(8, "Enter your date of birth."),
    address: z.string().min(8, "Enter your address."),
  }),
  z.object({
    action: z.literal("UPDATE_AVATAR"),
    image: z
      .string()
      .regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/, "Choose a PNG, JPEG or WebP image.")
      .max(2_800_000, "The image must be 2 MB or smaller."),
  }),
  z.object({ action: z.literal("REMOVE_AVATAR") }),
]);

export async function PATCH(request: Request) {
  return handle(async () => {
    const user = await requireUser();
    const body = await parseBody(request, schema);

    if (body.action === "UPDATE_AVATAR" || body.action === "REMOVE_AVATAR") {
      const avatarUrl = body.action === "UPDATE_AVATAR" ? body.image : null;
      await prisma.user.update({ where: { id: user.id }, data: { avatarUrl } });
      await audit({
        actorId: user.id,
        actorEmail: user.email,
        action: body.action === "UPDATE_AVATAR" ? "PROFILE_IMAGE_UPDATED" : "PROFILE_IMAGE_REMOVED",
        entity: "User",
        entityId: user.id,
      });
      return { avatarUrl };
    }

    if (body.action === "UPDATE_PROFILE") {
      await prisma.$transaction([
        prisma.user.update({
          where: { id: user.id },
          data: { fullName: body.fullName, phone: body.phone },
        }),
        prisma.profile.upsert({
          where: { userId: user.id },
          update: { city: body.city, address: body.address, occupation: body.occupation },
          create: {
            userId: user.id,
            city: body.city,
            address: body.address,
            occupation: body.occupation,
          },
        }),
      ]);
      await audit({
        actorId: user.id,
        actorEmail: user.email,
        action: "PROFILE_UPDATED",
        entity: "User",
        entityId: user.id,
      });
      return { updated: true };
    }

    await prisma.kycRecord.upsert({
      where: { userId: user.id },
      update: {
        cnic: body.cnic,
        dob: body.dob,
        address: body.address,
        status: "PENDING",
        submittedAt: new Date(),
        reviewedAt: null,
        reviewNote: null,
      },
      create: {
        userId: user.id,
        cnic: body.cnic,
        fullName: user.fullName,
        dob: body.dob,
        address: body.address,
        status: "PENDING",
      },
    });

    await audit({
      actorId: user.id,
      actorEmail: user.email,
      action: "KYC_SUBMITTED",
      entity: "KycRecord",
      entityId: user.id,
    });

    return { status: "PENDING" };
  });
}
