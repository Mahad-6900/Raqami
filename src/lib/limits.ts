import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/auth";

/**
 * Per-customer transaction limits by channel, enforced on the server.
 * Limits are stored in the database (TransactionLimit) and fall back to the
 * defaults below. Amounts are integer minor units (paisa).
 */
export const LIMIT_CHANNELS = ["WALLET", "BANK", "BILL", "DEPOSIT"] as const;
export type LimitChannel = (typeof LIMIT_CHANNELS)[number];

export const CHANNEL_LABELS: Record<LimitChannel, string> = {
  WALLET: "RAQAMI wallet transfer",
  BANK: "Bank / mobile wallet transfer",
  BILL: "Bill payment and top-up",
  DEPOSIT: "Card deposit",
};

export const DEFAULT_LIMITS: Record<LimitChannel, { daily: bigint; weekly: bigint; monthly: bigint }> = {
  WALLET: { daily: 200_000_00n, weekly: 700_000_00n, monthly: 2_500_000_00n },
  BANK: { daily: 500_000_00n, weekly: 1_500_000_00n, monthly: 5_000_000_00n },
  BILL: { daily: 100_000_00n, weekly: 400_000_00n, monthly: 1_000_000_00n },
  DEPOSIT: { daily: 500_000_00n, weekly: 1_500_000_00n, monthly: 3_000_000_00n },
};

export function isLimitChannel(value: string): value is LimitChannel {
  return (LIMIT_CHANNELS as readonly string[]).includes(value);
}

export type Period = "daily" | "weekly" | "monthly";

export function periodStart(period: Period, now = new Date()): Date {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  if (period === "weekly") {
    // Week starts on Monday (Pakistan business week).
    const day = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - day);
  }
  if (period === "monthly") d.setDate(1);
  return d;
}

/** Transactions that count against a channel limit. */
type TxFilter = {
  type: string | { in: string[] };
  channel: string | { in: string[] };
  direction: string;
  createdAt: { gte: Date };
  status: { in: string[] };
};

function transactionFilter(channel: LimitChannel, since: Date): TxFilter {
  const base = {
    createdAt: { gte: since },
    status: { in: ["COMPLETED", "PENDING"] },
  };
  switch (channel) {
    case "BILL":
      return { ...base, type: { in: ["BILL", "TOPUP"] }, channel: "BILLER", direction: "DEBIT" };
    case "DEPOSIT":
      return { ...base, type: "DEPOSIT", channel: "CARD", direction: "CREDIT" };
    case "BANK":
      return { ...base, type: "TRANSFER", channel: { in: ["BANK", "WALLET_PROVIDER"] }, direction: "DEBIT" };
    default:
      return { ...base, type: "TRANSFER", channel: "WALLET", direction: "DEBIT" };
  }
}

export async function limitsForUser(userId: string) {
  const rows = await prisma.transactionLimit.findMany({ where: { userId } });
  return LIMIT_CHANNELS.map((channel) => {
    const row = rows.find((r) => r.channel === channel);
    const fallback = DEFAULT_LIMITS[channel];
    return {
      channel,
      label: CHANNEL_LABELS[channel],
      dailyMinor: (row?.dailyMinor ?? fallback.daily).toString(),
      weeklyMinor: (row?.weeklyMinor ?? fallback.weekly).toString(),
      monthlyMinor: (row?.monthlyMinor ?? fallback.monthly).toString(),
      custom: Boolean(row),
    };
  });
}

export async function usageForUser(userId: string) {
  const monthStart = periodStart("monthly");
  const rows = await prisma.transaction.findMany({
    where: {
      userId,
      createdAt: { gte: monthStart },
      status: { in: ["COMPLETED", "PENDING"] },
    },
    select: {
      type: true,
      direction: true,
      channel: true,
      amountMinor: true,
      feeMinor: true,
      createdAt: true,
    },
  });

  const dayStart = periodStart("daily");
  const weekStart = periodStart("weekly");

  return LIMIT_CHANNELS.map((channel) => {
    const matching = rows.filter((t) => {
      const f = transactionFilter(channel, monthStart);
      const typeOk = Array.isArray(f.type) ? f.type.includes(t.type) : t.type === f.type;
      const channelOk = Array.isArray(f.channel)
        ? f.channel.includes(t.channel)
        : t.channel === f.channel;
      return typeOk && t.direction === f.direction && channelOk;
    });
    const sum = (since: Date) =>
      matching
        .filter((t) => t.createdAt >= since)
        .reduce((s, t) => s + t.amountMinor + (t.direction === "DEBIT" ? t.feeMinor : 0n), 0n);
    return { channel, daily: sum(dayStart), weekly: sum(weekStart), monthly: sum(monthStart) };
  });
}

export async function remainingLimits(userId: string) {
  const [limits, usage] = await Promise.all([limitsForUser(userId), usageForUser(userId)]);
  return limits.map((limit) => {
    const used = usage.find((u) => u.channel === limit.channel)!;
    return {
      ...limit,
      usage: {
        daily: used.daily.toString(),
        weekly: used.weekly.toString(),
        monthly: used.monthly.toString(),
      },
      remaining: {
        daily: (BigInt(limit.dailyMinor) - used.daily > 0n ? BigInt(limit.dailyMinor) - used.daily : 0n).toString(),
        weekly: (BigInt(limit.weeklyMinor) - used.weekly > 0n ? BigInt(limit.weeklyMinor) - used.weekly : 0n).toString(),
        monthly: (BigInt(limit.monthlyMinor) - used.monthly > 0n ? BigInt(limit.monthlyMinor) - used.monthly : 0n).toString(),
      },
    };
  });
}

/** Throw a 400 when the requested amount would exceed a configured limit. */
export async function assertWithinLimits(userId: string, channel: LimitChannel, amountMinor: bigint) {
  const [limits, usage] = await Promise.all([limitsForUser(userId), usageForUser(userId)]);
  const limit = limits.find((l) => l.channel === channel);
  const used = usage.find((u) => u.channel === channel);
  if (!limit || !used) return;

  const checks: Array<{ period: Period; label: string }> = [
    { period: "daily", label: "daily" },
    { period: "weekly", label: "weekly" },
    { period: "monthly", label: "monthly" },
  ];
  for (const { period, label } of checks) {
    const cap = BigInt(limit[`${period}Minor` as "dailyMinor" | "weeklyMinor" | "monthlyMinor"]);
    const already = used[period];
    if (already + amountMinor > cap) {
      const left = cap - already > 0n ? cap - already : 0n;
      throw new HttpError(
        400,
        `This payment exceeds your ${label} ${CHANNEL_LABELS[channel].toLowerCase()} limit. Remaining: PKR ${(
          Number(left) / 100
        ).toLocaleString("en-PK", { minimumFractionDigits: 2 })}.`
      );
    }
  }
}
