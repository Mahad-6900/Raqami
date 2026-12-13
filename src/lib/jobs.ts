import { prisma } from "@/lib/prisma";
import { runReconciliation } from "@/lib/reconciliation";
import { processStripeEvent } from "@/lib/webhooks";
import type { StripeEvent } from "@/lib/payments";

/**
 * Database-backed background job runner.
 *
 * Jobs are rows with a type, a dedupe key, attempts and a retry time. The
 * runner is called by the admin console and by the protected cron endpoint, so
 * the app works without an external queue and never double-processes a job
 * that is already running.
 */
export const JOB_TYPES = [
  "reconcile.daily",
  "webhook.retry",
  "deposit.expire",
  "session.cleanup",
] as const;

export type JobType = (typeof JOB_TYPES)[number];

export const JOB_LABELS: Record<JobType, string> = {
  "reconcile.daily": "Daily ledger reconciliation",
  "webhook.retry": "Retry failed payment webhooks",
  "deposit.expire": "Expire unconfirmed deposits",
  "session.cleanup": "Clean up old sessions",
};

export async function enqueueJob(input: {
  type: JobType;
  dedupeKey?: string;
  payload?: Record<string, unknown>;
  runAt?: Date;
}) {
  if (input.dedupeKey) {
    const existing = await prisma.backgroundJob.findUnique({ where: { dedupeKey: input.dedupeKey } });
    if (existing) return existing;
  }
  return prisma.backgroundJob.create({
    data: {
      type: input.type,
      dedupeKey: input.dedupeKey,
      payload: input.payload ? JSON.stringify(input.payload) : null,
      runAt: input.runAt ?? new Date(),
    },
  });
}

async function runHandler(job: { type: string; payload: string | null }) {
  switch (job.type as JobType) {
    case "reconcile.daily": {
      const run = await runReconciliation({ createdBy: "system:job" });
      return { reference: run.reference, status: run.status, mismatches: run.mismatches };
    }
    case "webhook.retry": {
      const events = await prisma.webhookEvent.findMany({
        where: {
          status: "FAILED",
          attempts: { lt: 3 },
          OR: [{ nextRetryAt: null }, { nextRetryAt: { lte: new Date() } }],
        },
        orderBy: { createdAt: "asc" },
        take: 10,
      });
      let processed = 0;
      for (const event of events) {
        await prisma.webhookEvent.update({
          where: { id: event.id },
          data: { attempts: { increment: 1 } },
        });
        try {
          const parsed = JSON.parse(event.payload) as StripeEvent;
          await processStripeEvent(parsed);
          await prisma.webhookEvent.update({
            where: { id: event.id },
            data: { status: "PROCESSED", lastError: null, processedAt: new Date() },
          });
          processed += 1;
        } catch (error) {
          const attempts = event.attempts + 1;
          await prisma.webhookEvent.update({
            where: { id: event.id },
            data: {
              lastError: error instanceof Error ? error.message : "Unknown error",
              nextRetryAt: new Date(Date.now() + Math.min(60, 2 ** attempts) * 60 * 1000),
            },
          });
        }
      }
      return { retried: events.length, processed };
    }
    case "deposit.expire": {
      const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const stale = await prisma.transaction.findMany({
        where: { type: "DEPOSIT", status: "PENDING", createdAt: { lt: cutoff } },
        select: { id: true },
      });
      if (stale.length) {
        await prisma.transaction.updateMany({
          where: { id: { in: stale.map((s) => s.id) } },
          data: {
            status: "FAILED",
            failureReason: "Checkout expired without provider confirmation.",
          },
        });
      }
      return { expired: stale.length };
    }
    case "session.cleanup": {
      const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const result = await prisma.session.deleteMany({
        where: { OR: [{ revokedAt: { lt: cutoff } }, { expiresAt: { lt: new Date() } }] },
      });
      return { removed: result.count };
    }
    default:
      throw new Error(`Unknown job type: ${job.type}`);
  }
}

export async function runJob(jobId: string) {
  const job = await prisma.backgroundJob.findUnique({ where: { id: jobId } });
  if (!job) throw new Error("Job not found.");
  if (job.status === "SUCCEEDED" || job.status === "RUNNING") return job;

  const claimed = await prisma.backgroundJob.updateMany({
    where: { id: job.id, status: { in: ["PENDING", "FAILED"] } },
    data: { status: "RUNNING", attempts: { increment: 1 } },
  });
  if (claimed.count === 0) return job;

  try {
    const result = await runHandler(job);
    return prisma.backgroundJob.update({
      where: { id: job.id },
      data: {
        status: "SUCCEEDED",
        result: JSON.stringify(result),
        lastError: null,
      },
    });
  } catch (error) {
    const attempts = job.attempts + 1;
    return prisma.backgroundJob.update({
      where: { id: job.id },
      data: {
        status: attempts >= job.maxAttempts ? "FAILED" : "PENDING",
        lastError: error instanceof Error ? error.message : "Unknown error",
        runAt: new Date(Date.now() + Math.min(30, 2 ** attempts) * 60 * 1000),
      },
    });
  }
}

export async function runDueJobs(limit = 10) {
  const due = await prisma.backgroundJob.findMany({
    where: { status: { in: ["PENDING", "FAILED"] }, runAt: { lte: new Date() }, attempts: { lt: 3 } },
    orderBy: { runAt: "asc" },
    take: limit,
  });
  const results = [];
  for (const job of due) {
    const updated = await runJob(job.id);
    results.push({ id: updated.id, type: updated.type, status: updated.status });
  }
  return results;
}

/** Queue the standard recurring jobs once per day. */
export async function enqueueScheduledJobs() {
  const day = new Date().toISOString().slice(0, 10);
  const queued = [];
  for (const type of JOB_TYPES) {
    queued.push(await enqueueJob({ type, dedupeKey: `${type}:${day}` }));
  }
  return queued;
}
