import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { handle } from "@/lib/http";

export async function GET(request: Request) {
  return handle(async () => {
    await requireAdmin();
    const url = new URL(request.url);
    const q = url.searchParams.get("q")?.trim() ?? "";
    const status = url.searchParams.get("status") ?? "ALL";
    const page = Math.max(1, Number(url.searchParams.get("page") ?? 1));
    const pageSize = 8;

    const where = {
      role: "CUSTOMER",
      ...(status !== "ALL" ? { status } : {}),
      ...(q
        ? {
            OR: [
              { fullName: { contains: q } },
              { email: { contains: q } },
              { phone: { contains: q } },
              { wallet: { accountNumber: { contains: q } } },
            ],
          }
        : {}),
    };

    const [total, users] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        include: {
          wallet: true,
          kyc: true,
          profile: true,
          _count: { select: { cards: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      pagination: { page, pageSize, total, pages: Math.max(1, Math.ceil(total / pageSize)) },
      customers: users.map((u) => ({
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        phone: u.phone,
        status: u.status,
        createdAt: u.createdAt.toISOString(),
        city: u.profile?.city ?? null,
        accountNumber: u.wallet?.accountNumber ?? null,
        balanceMinor: u.wallet?.balanceMinor.toString() ?? "0",
        walletStatus: u.wallet?.status ?? null,
        kycStatus: u.kyc?.status ?? "PENDING",
        cards: u._count.cards,
      })),
    };
  });
}
