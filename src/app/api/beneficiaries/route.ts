import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { audit, handle, parseBody } from "@/lib/http";
import { findBank } from "@/lib/banks";

const schema = z.object({
  displayName: z.string().min(2, "Enter a name."),
  accountTitle: z.string().min(3, "Enter the account title."),
  accountNumber: z.string().min(5, "Enter the account number."),
  iban: z.string().optional(),
  bankCode: z.string().min(1, "Choose a bank."),
  isFavorite: z.boolean().optional().default(false),
});

export async function GET() {
  return handle(async () => {
    const user = await requireUser();
    const rows = await prisma.beneficiary.findMany({
      where: { userId: user.id },
      orderBy: [{ isFavorite: "desc" }, { createdAt: "desc" }],
    });
    return {
      beneficiaries: rows.map((b) => ({
        id: b.id,
        displayName: b.displayName,
        accountTitle: b.accountTitle,
        accountNumber: b.accountNumber,
        iban: b.iban,
        bankCode: b.bankCode,
        bankName: b.bankName,
        kind: b.kind,
        isFavorite: b.isFavorite,
      })),
    };
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser();
    const body = await parseBody(request, schema);
    const bank = findBank(body.bankCode);
    if (!bank) throw new Error("Choose a valid bank.");

    const existing = await prisma.beneficiary.findFirst({
      where: { userId: user.id, accountNumber: body.accountNumber, bankCode: body.bankCode },
    });
    if (existing) throw new Error("This beneficiary already exists.");

    const created = await prisma.beneficiary.create({
      data: {
        userId: user.id,
        displayName: body.displayName,
        accountTitle: body.accountTitle,
        accountNumber: body.accountNumber,
        iban: body.iban || null,
        bankCode: bank.code,
        bankName: bank.name,
        kind: bank.code === "RAQAMI" ? "INTERNAL" : bank.kind === "WALLET" ? "WALLET" : "BANK",
        isFavorite: body.isFavorite,
      },
    });

    await audit({
      actorId: user.id,
      actorEmail: user.email,
      action: "BENEFICIARY_ADDED",
      entity: "Beneficiary",
      entityId: created.id,
    });

    return { id: created.id };
  });
}

export async function DELETE(request: Request) {
  return handle(async () => {
    const user = await requireUser();
    const id = new URL(request.url).searchParams.get("id");
    if (!id) throw new Error("Beneficiary id is required.");
    await prisma.beneficiary.deleteMany({ where: { id, userId: user.id } });
    return { deleted: true };
  });
}
