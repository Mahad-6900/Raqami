import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { audit, handle, parseBody } from "@/lib/http";

export async function GET(request: Request) {
  return handle(async () => {
    await requireAdmin();
    const status = new URL(request.url).searchParams.get("status") ?? "ALL";
    const records = await prisma.kycRecord.findMany({
      where: status !== "ALL" ? { status } : {},
      include: { user: { select: { fullName: true, email: true } } },
      orderBy: { submittedAt: "desc" },
      take: 50,
    });

    return {
      records: records.map((r) => ({
        id: r.id,
        userId: r.userId,
        customer: r.user.fullName,
        email: r.user.email,
        cnic: r.cnic || "—",
        dob: r.dob,
        address: r.address,
        status: r.status,
        reviewNote: r.reviewNote,
        submittedAt: r.submittedAt.toISOString(),
      })),
    };
  });
}

const schema = z.object({
  userId: z.string(),
  status: z.enum(["VERIFIED", "REJECTED"]),
  note: z.string().optional(),
});

export async function PATCH(request: Request) {
  return handle(async () => {
    const admin = await requireAdmin();
    const body = await parseBody(request, schema);

    const record = await prisma.kycRecord.update({
      where: { userId: body.userId },
      data: {
        status: body.status,
        reviewNote: body.note ?? null,
        reviewedBy: admin.email,
        reviewedAt: new Date(),
      },
    });

    await prisma.notification.create({
      data: {
        userId: body.userId,
        type: body.status === "VERIFIED" ? "INFO" : "SECURITY",
        title: body.status === "VERIFIED" ? "KYC verified" : "KYC needs attention",
        body:
          body.status === "VERIFIED"
            ? "Your identity documents are verified. Your account limits are now fully active."
            : `Your KYC review was rejected. ${body.note ?? "Please resubmit clear documents."}`,
      },
    });

    await audit({
      actorId: admin.id,
      actorEmail: admin.email,
      action: `KYC_${body.status}`,
      entity: "KycRecord",
      entityId: body.userId,
      metadata: { note: body.note ?? null },
    });

    return { status: record.status };
  });
}
