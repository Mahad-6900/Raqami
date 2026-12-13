
import { performance } from "node:perf_hooks";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/http";
import { serializeTransaction } from "@/lib/banking";

type AnalyticsRow = {
  month: string;
  direction: string;
  type: string;
  total: bigint | number;
  count: bigint | number;
};

export async function GET() {
  return handle(async () => {
    const requestStart = performance.now();

    const authStart = performance.now();
    const user = await requireUser();
    const authMs = performance.now() - authStart;

    const now = new Date();
    const since = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1)
    );

    const dbStart = performance.now();

    const [record, cards, recent, pending, notifications, analyticsRows] =
      await Promise.all([
        prisma.user.findUnique({
          where: { id: user.id },
          select: {
            fullName: true,
            email: true,
            phone: true,
            avatarUrl: true,
            emailVerified: true,
            wallet: {
              select: {
                accountNumber: true,
                iban: true,
                currency: true,
                balanceMinor: true,
                availableMinor: true,
                heldMinor: true,
                dailyLimitMinor: true,
                status: true,
              },
            },
            profile: { select: { city: true } },
            kyc: { select: { status: true } },
          },
        }),

        prisma.debitCard.findMany({
          where: { userId: user.id },
          orderBy: [{ status: "asc" }, { createdAt: "desc" }],
          select: {
            id: true,
            last4: true,
            tier: true,
            status: true,
            cardType: true,
            network: true,
            createdAt: true,
          },
        }),

        prisma.transaction.findMany({
          where: { userId: user.id },
          orderBy: { createdAt: "desc" },
          take: 8,
        }),

        prisma.transaction.count({
          where: { userId: user.id, status: "PENDING" },
        }),

        prisma.notification.findMany({
          where: { userId: user.id },
          orderBy: { createdAt: "desc" },
          take: 6,
          select: {
            id: true,
            type: true,
            title: true,
            body: true,
            read: true,
            createdAt: true,
          },
        }),

        prisma.$queryRaw<AnalyticsRow[]>`
          SELECT
            strftime('%Y-%m', createdAt / 1000, 'unixepoch') AS month,
            direction,
            type,
            SUM(amountMinor) AS total,
            COUNT(*) AS count
          FROM "Transaction"
          WHERE userId = ${user.id}
            AND status = 'COMPLETED'
            AND createdAt >= ${since.getTime()}
          GROUP BY month, direction, type
        `,
      ]);

    const dbMs = performance.now() - dbStart;

    const wallet = record?.wallet ?? null;
    const monthly = new Map<string, { income: number; expense: number }>();

    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

      monthly.set(month, { income: 0, expense: 0 });
    }

    const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    let monthIncome = 0;
    let monthExpense = 0;
    const categoryTotals = new Map<string, number>();

    for (const row of analyticsRows) {
      if (!row.month) continue;

      const bucket = monthly.get(row.month);
      const rupees = Number(row.total) / 100;

      if (row.direction === "CREDIT") {
        if (bucket) bucket.income += rupees;
        if (row.month === currentMonth) monthIncome += rupees;
      } else {
        if (bucket) bucket.expense += rupees;
        if (row.month === currentMonth) monthExpense += rupees;

        const label =
          row.type === "BILL"
            ? "Bills"
            : row.type === "CARD"
              ? "Card"
              : row.type === "TOPUP"
                ? "Top-up"
                : "Transfers";

        categoryTotals.set(
          label,
          (categoryTotals.get(label) ?? 0) + rupees
        );
      }
    }

    const response = {
      wallet: wallet
        ? {
            accountNumber: wallet.accountNumber,
            iban: wallet.iban,
            currency: wallet.currency,
            balanceMinor: wallet.balanceMinor.toString(),
            availableMinor: wallet.availableMinor.toString(),
            heldMinor: wallet.heldMinor.toString(),
            dailyLimitMinor: wallet.dailyLimitMinor.toString(),
            status: wallet.status,
          }
        : null,

      customer: {
        fullName: record?.fullName,
        email: record?.email,
        phone: record?.phone,
        avatarUrl: record?.avatarUrl ?? null,
        kycStatus: record?.kyc?.status ?? "PENDING",
        emailVerified: record?.emailVerified ?? false,
        city: record?.profile?.city ?? null,
      },

      cards: cards.map((c) => ({
        id: c.id,
        last4: c.last4,
        tier: c.tier,
        status: c.status,
        cardType: c.cardType,
        network: c.network,
      })),

      activeCards: cards.filter((c) => c.status === "ACTIVE").length,
      transactions: recent.map(serializeTransaction),
      pendingCount: pending,

      notifications: notifications.map((n) => ({
        id: n.id,
        type: n.type,
        title: n.title,
        body: n.body,
        read: n.read,
        createdAt: n.createdAt.toISOString(),
      })),

      analytics: {
        monthly: [...monthly.entries()].map(([month, values]) => {
          const [year, monthNumber] = month.split("-").map(Number);
          const label = new Date(Date.UTC(year, monthNumber - 1, 1))
            .toLocaleDateString("en-PK", { month: "short", timeZone: "UTC" });

          return {
            month,
            label,
            income: Math.round(values.income),
            expense: Math.round(values.expense),
          };
        }),

        categories: [...categoryTotals.entries()].map(([name, value]) => ({
          name,
          value: Math.round(value),
        })),

        monthIncome: Math.round(monthIncome),
        monthExpense: Math.round(monthExpense),
      },

      demoData: false,
    };

    const totalMs = performance.now() - requestStart;

    console.info("[RAQAMI PERFORMANCE] Dashboard", {
      authenticationMs: Number(authMs.toFixed(2)),
      databaseQueriesMs: Number(dbMs.toFixed(2)),
      totalMs: Number(totalMs.toFixed(2)),
    });

    return response;
  });
}
