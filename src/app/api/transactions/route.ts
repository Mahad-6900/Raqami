import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/http";
import { serializeTransaction } from "@/lib/banking";
import type { Prisma } from "@prisma/client";

export async function GET(request: Request) {
  return handle(async () => {
    const user = await requireUser();
    const url = new URL(request.url);
    const query = url.searchParams.get("q")?.trim() ?? "";
    const type = url.searchParams.get("type") ?? "ALL";
    const status = url.searchParams.get("status") ?? "ALL";
    const direction = url.searchParams.get("direction") ?? "ALL";
    const from = url.searchParams.get("from");
    const to = url.searchParams.get("to");
    const page = Math.max(1, Number(url.searchParams.get("page") ?? 1));
    const pageSize = Math.min(50, Number(url.searchParams.get("pageSize") ?? 10));

    const where: Prisma.TransactionWhereInput = { userId: user.id };
    if (type !== "ALL") where.type = type;
    if (status !== "ALL") where.status = status;
    if (direction !== "ALL") where.direction = direction;
    if (from || to) {
      where.createdAt = {};
      if (from) where.createdAt.gte = new Date(from);
      if (to) {
        const end = new Date(to);
        end.setHours(23, 59, 59, 999);
        where.createdAt.lte = end;
      }
    }
    if (query) {
      where.OR = [
        { reference: { contains: query } },
        { description: { contains: query } },
        { counterpartyName: { contains: query } },
        { counterpartyAccount: { contains: query } },
      ];
    }

    const [total, rows, totals] = await Promise.all([
      prisma.transaction.count({ where }),
      prisma.transaction.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.transaction.groupBy({
        by: ["direction"],
        where: { userId: user.id, status: "COMPLETED" },
        _sum: { amountMinor: true },
      }),
    ]);

    const inflow = totals.find((t) => t.direction === "CREDIT")?._sum.amountMinor ?? 0n;
    const outflow = totals.find((t) => t.direction === "DEBIT")?._sum.amountMinor ?? 0n;

    return {
      transactions: rows.map(serializeTransaction),
      pagination: { page, pageSize, total, pages: Math.max(1, Math.ceil(total / pageSize)) },
      summary: { inflowMinor: inflow.toString(), outflowMinor: outflow.toString() },
    };
  });
}
