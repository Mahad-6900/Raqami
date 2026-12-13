import { prisma } from "@/lib/prisma";

/**
 * Rule-based transaction monitoring. Flags are advisory records for the admin
 * team; they never block a payment by themselves.
 */
export type RiskRule = "HIGH_AMOUNT" | "VELOCITY" | "REPEATED_FAILURE" | "NEW_ACCOUNT_HIGH_VALUE";

export const RISK_RULES: Record<RiskRule, { label: string; severity: "LOW" | "MEDIUM" | "HIGH"; score: number }> = {
  HIGH_AMOUNT: { label: "Unusually large amount", severity: "HIGH", score: 80 },
  VELOCITY: { label: "Many debits in a short window", severity: "HIGH", score: 75 },
  REPEATED_FAILURE: { label: "Repeated failed transfers", severity: "MEDIUM", score: 60 },
  NEW_ACCOUNT_HIGH_VALUE: { label: "New account, high value movement", severity: "MEDIUM", score: 55 },
};

const HIGH_AMOUNT_MINOR = 20_000_000n; // PKR 200,000
const NEW_ACCOUNT_AMOUNT_MINOR = 5_000_000n; // PKR 50,000
const NEW_ACCOUNT_DAYS = 7;

async function raise(flag: {
  transactionId: string;
  reference: string;
  userId: string;
  rule: RiskRule;
  detail: string;
}) {
  const existing = await prisma.riskFlag.findFirst({
    where: { transactionId: flag.transactionId, rule: flag.rule },
  });
  if (existing) return existing;

  const meta = RISK_RULES[flag.rule];
  return prisma.riskFlag.create({
    data: {
      transactionId: flag.transactionId,
      reference: flag.reference,
      userId: flag.userId,
      rule: flag.rule,
      severity: meta.severity,
      score: meta.score,
      note: flag.detail,
    },
  });
}

/** Evaluate one completed/pending debit transaction and raise risk flags. */
export async function evaluateTransactionRisk(input: {
  transactionId: string;
  reference: string;
  userId: string;
  amountMinor: bigint;
}) {
  const flags: string[] = [];
  const now = Date.now();

  if (input.amountMinor >= HIGH_AMOUNT_MINOR) {
    await raise({
      ...input,
      rule: "HIGH_AMOUNT",
      detail: `Amount is at or above PKR 200,000.`,
    });
    flags.push("HIGH_AMOUNT");
  }

  const recent = await prisma.transaction.count({
    where: {
      userId: input.userId,
      direction: "DEBIT",
      createdAt: { gte: new Date(now - 10 * 60 * 1000) },
    },
  });
  if (recent >= 5) {
    await raise({
      ...input,
      rule: "VELOCITY",
      detail: `${recent} debit transactions in the last 10 minutes.`,
    });
    flags.push("VELOCITY");
  }

  const failed = await prisma.transaction.count({
    where: {
      userId: input.userId,
      status: "FAILED",
      createdAt: { gte: new Date(now - 24 * 60 * 60 * 1000) },
    },
  });
  if (failed >= 3) {
    await raise({
      ...input,
      rule: "REPEATED_FAILURE",
      detail: `${failed} failed transactions in the last 24 hours.`,
    });
    flags.push("REPEATED_FAILURE");
  }

  const user = await prisma.user.findUnique({
    where: { id: input.userId },
    select: { createdAt: true },
  });
  const accountAge = user ? now - user.createdAt.getTime() : Infinity;
  if (input.amountMinor >= NEW_ACCOUNT_AMOUNT_MINOR && accountAge < NEW_ACCOUNT_DAYS * 24 * 60 * 60 * 1000) {
    await raise({
      ...input,
      rule: "NEW_ACCOUNT_HIGH_VALUE",
      detail: `Account is less than ${NEW_ACCOUNT_DAYS} days old and moved a high amount.`,
    });
    flags.push("NEW_ACCOUNT_HIGH_VALUE");
  }

  return flags;
}

export async function listRiskFlags(input: { status?: string; q?: string; page?: number }) {
  const page = Math.max(1, input.page ?? 1);
  const pageSize = 12;
  const where = {
    ...(input.status && input.status !== "ALL" ? { status: input.status } : {}),
    ...(input.q
      ? {
          OR: [
            { reference: { contains: input.q } },
            { note: { contains: input.q } },
            { rule: { contains: input.q } },
          ],
        }
      : {}),
  };

  const [total, rows] = await Promise.all([
    prisma.riskFlag.count({ where }),
    prisma.riskFlag.findMany({
      where,
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  const userIds = [...new Set(rows.map((r) => r.userId))];
  const users = await prisma.user.findMany({
    where: { id: { in: userIds } },
    select: { id: true, fullName: true, email: true },
  });
  const byId = new Map(users.map((u) => [u.id, u]));

  return {
    pagination: { page, pageSize, total, pages: Math.max(1, Math.ceil(total / pageSize)) },
    flags: rows.map((r) => ({
      id: r.id,
      reference: r.reference,
      transactionId: r.transactionId,
      rule: r.rule,
      ruleLabel: RISK_RULES[r.rule as RiskRule]?.label ?? r.rule,
      severity: r.severity,
      score: r.score,
      status: r.status,
      note: r.note,
      reviewedBy: r.reviewedBy,
      createdAt: r.createdAt.toISOString(),
      customer: byId.get(r.userId)?.fullName ?? "Unknown",
      customerEmail: byId.get(r.userId)?.email ?? "",
    })),
  };
}
