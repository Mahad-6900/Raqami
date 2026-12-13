import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { audit, handle, parseBody } from "@/lib/http";
import {
  enqueueJob,
  enqueueScheduledJobs,
  JOB_LABELS,
  JOB_TYPES,
  runDueJobs,
  runJob,
} from "@/lib/jobs";

export async function GET() {
  return handle(async () => {
    await requireAdmin();
    const jobs = await prisma.backgroundJob.findMany({ orderBy: { createdAt: "desc" }, take: 30 });
    return {
      types: JOB_TYPES.map((type) => ({ type, label: JOB_LABELS[type] })),
      jobs: jobs.map((job) => ({
        id: job.id,
        type: job.type,
        label: JOB_LABELS[job.type as keyof typeof JOB_LABELS] ?? job.type,
        status: job.status,
        attempts: job.attempts,
        maxAttempts: job.maxAttempts,
        lastError: job.lastError,
        result: job.result,
        runAt: job.runAt.toISOString(),
        createdAt: job.createdAt.toISOString(),
      })),
    };
  });
}

const schema = z.object({
  action: z.enum(["run-due", "enqueue-daily", "run"]),
  jobId: z.string().optional(),
});

export async function POST(request: Request) {
  return handle(async () => {
    const admin = await requireAdmin();
    const body = await parseBody(request, schema);

    if (body.action === "run-due") {
      const results = await runDueJobs();
      await audit({
        actorId: admin.id,
        actorEmail: admin.email,
        action: "JOBS_RUN_DUE",
        entity: "BackgroundJob",
        metadata: { ran: results.length },
      });
      return { results };
    }

    if (body.action === "enqueue-daily") {
      const jobs = await enqueueScheduledJobs();
      await audit({
        actorId: admin.id,
        actorEmail: admin.email,
        action: "JOBS_ENQUEUED_DAILY",
        entity: "BackgroundJob",
        metadata: { count: jobs.length },
      });
      return { queued: jobs.length };
    }

    if (!body.jobId) throw new Error("Choose a job to run.");
    const updated = await runJob(body.jobId);
    await audit({
      actorId: admin.id,
      actorEmail: admin.email,
      action: "JOB_RUN",
      entity: "BackgroundJob",
      entityId: updated.id,
      metadata: { status: updated.status },
    });
    return { id: updated.id, status: updated.status, lastError: updated.lastError };
  });
}
