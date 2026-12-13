import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { handle } from "@/lib/http";
import { serializeTransaction } from "@/lib/banking";
import type { Prisma } from "@prisma/client";

export async function GET(request: Request) {
  return handle(async () => {
    await requireAdmin();
    const url = new URL(request.url);
    const q = url.searchParams.get("q")?.trim() ?? "";
    const status = url.searchParams.get("status") ?? "ALL";
    const type = url.searchParams.get("type") ?? "ALL";
    const page = Math.max(1, Number(url.searchParams.get("page") ?? 1));
    const pageSize = 8;

    const where: Prisma.TransactionWhereInput = {
      ...(status !== "ALL" ? { status } : {}),
      ...(type !== "ALL" ? { type } : {}),
      ...(q
        ? {
            OR: [
              { reference: { contains: q } },
              { counterpartyName: { contains: q } },
              { counterpartyAccount: { contains: q } },
              { user: { email: { contains: q } } },
            ],
          }
        : {}),
    };

    const [total, rows] = await Promise.all([
      prisma.transaction.count({ where }),
      prisma.transaction.findMany({
        where,
        include: { user: { select: { fullName: true, email: true } } },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      pagination: { page, pageSize, total, pages: Math.max(1, Math.ceil(total / pageSize)) },
      transactions: rows.map((t) => ({
        ...serializeTransaction(t),
        customer: t.user.fullName,
        customerEmail: t.user.email,
      })),
    };
  });
}
