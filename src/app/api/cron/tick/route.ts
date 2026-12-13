import { enqueueJob, runDueJobs } from "@/lib/jobs";
import { runDueScheduledPayments } from "@/lib/services";

/**
 * Cron entry point for a platform scheduler (AWS EventBridge, Vercel Cron,
 * Kubernetes CronJob). Protect it with CRON_SECRET; the header must match.
 */
export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) {
    return Response.json({ error: "CRON_SECRET is not configured." }, { status: 503 });
  }
  const provided = request.headers.get("x-cron-secret") ?? "";
  if (provided !== secret) {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }

  const day = new Date().toISOString().slice(0, 10);
  await enqueueJob({ type: "reconcile.daily", dedupeKey: `reconcile.daily:${day}` });
  await enqueueJob({ type: "webhook.retry", dedupeKey: `webhook.retry:${day}` });
  await enqueueJob({ type: "deposit.expire", dedupeKey: `deposit.expire:${day}` });
  await enqueueJob({ type: "session.cleanup", dedupeKey: `session.cleanup:${day}` });

  const results = await runDueJobs(10);
  const scheduled = await runDueScheduledPayments(25);
  return Response.json({ ok: true, ran: results, scheduled });
}
