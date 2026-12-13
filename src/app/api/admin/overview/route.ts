import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { handle } from "@/lib/http";
import { trialBalance } from "@/lib/ledger";
import { serializeTransaction } from "@/lib/banking";

export async function GET() {
  return handle(async () => {
    await requireAdmin();

    const sixMonthsAgo = new Date();
    sixMonthsAgo.setDate(1);
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 5);
    sixMonthsAgo.setHours(0, 0, 0, 0);

    const [customers, wallets, totals, transactionCount, transactions, kycPending, applications, failed, audit, integrations] =
      await Promise.all([
        prisma.user.count({ where: { role: "CUSTOMER" } }),
        prisma.wallet.findMany({ select: { balanceMinor: true, availableMinor: true, status: true } }),
        prisma.transaction.groupBy({
          by: ["direction"],
          where: { status: "COMPLETED" },
          _sum: { amountMinor: true },
        }),
        prisma.transaction.count({ where: { status: "COMPLETED" } }),
        prisma.transaction.findMany({
          where: { status: "COMPLETED", createdAt: { gte: sixMonthsAgo } },
          select: { amountMinor: true, direction: true, type: true, createdAt: true },
        }),
        prisma.kycRecord.count({ where: { status: "PENDING" } }),
        prisma.cardApplication.count({ where: { status: { in: ["SUBMITTED", "UNDER_REVIEW"] } } }),
        prisma.transaction.findMany({
          where: { status: "FAILED" },
          orderBy: { createdAt: "desc" },
          take: 6,
        }),
        prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 10 }),
        prisma.bankIntegration.findMany({ orderBy: { bankName: "asc" } }),
      ]);

    const deposits = totals.find((t) => t.direction === "CREDIT")?._sum.amountMinor ?? 0n;
    const withdrawals = totals.find((t) => t.direction === "DEBIT")?._sum.amountMinor ?? 0n;

    const volumeByMonth = new Map<string, { volume: number; count: number }>();
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setDate(1);
      d.setMonth(d.getMonth() - i);
      volumeByMonth.set(d.toISOString().slice(0, 7), { volume: 0, count: 0 });
    }
    for (const t of transactions) {
      const key = t.createdAt.toISOString().slice(0, 7);
      const bucket = volumeByMonth.get(key);
      if (bucket) {
        bucket.volume += Number(t.amountMinor) / 100;
        bucket.count += 1;
      }
    }

    const typeSplit = new Map<string, number>();
    for (const t of transactions) {
      typeSplit.set(t.type, (typeSplit.get(t.type) ?? 0) + Number(t.amountMinor) / 100);
    }

    const ledger = await trialBalance(prisma);

    return {
      stats: {
        customers,
        activeAccounts: wallets.filter((w) => w.status === "ACTIVE").length,
        totalDepositsMinor: deposits.toString(),
        totalWithdrawalsMinor: withdrawals.toString(),
        custodiedMinor: wallets
          .reduce((s, w) => s + w.balanceMinor, 0n)
          .toString(),
        transactionCount,
        kycPending,
        cardApplicationsPending: applications,
        failedCount: failed.length,
        ledgerBalanced: ledger.balanced,
        ledgerLines: ledger.entries,
      },
      volumeSeries: [...volumeByMonth.entries()].map(([month, v]) => ({
        month,
        label: new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-PK", { month: "short" }),
        volume: Math.round(v.volume),
        count: v.count,
      })),
      typeSplit: [...typeSplit.entries()].map(([name, value]) => ({ name, value: Math.round(value) })),
      failed: failed.map(serializeTransaction),
      audit: audit.map((a) => ({
        id: a.id,
        actorEmail: a.actorEmail,
        action: a.action,
        entity: a.entity,
        entityId: a.entityId,
        ip: a.ip,
        createdAt: a.createdAt.toISOString(),
      })),
      integrations: integrations.map((i) => ({
        bankCode: i.bankCode,
        bankName: i.bankName,
        kind: i.kind,
        mode: i.mode,
        status: i.status,
        latencyMs: i.latencyMs,
        logoColor: i.logoColor,
      })),
      demoData: false,
    };
  });
}
