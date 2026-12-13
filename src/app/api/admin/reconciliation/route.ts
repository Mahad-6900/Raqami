import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { audit, handle } from "@/lib/http";
import { parseReport, runReconciliation } from "@/lib/reconciliation";

export async function GET() {
  return handle(async () => {
    await requireAdmin();
    const runs = await prisma.reconciliationRun.findMany({
      orderBy: { createdAt: "desc" },
      take: 10,
    });
    return {
      latest: runs[0]
        ? {
            id: runs[0].id,
            reference: runs[0].reference,
            status: runs[0].status,
            checked: runs[0].checked,
            mismatches: runs[0].mismatches,
            createdAt: runs[0].createdAt.toISOString(),
            periodStart: runs[0].periodStart.toISOString(),
            periodEnd: runs[0].periodEnd.toISOString(),
            report: parseReport(runs[0].report),
          }
        : null,
      runs: runs.map((r) => ({
        id: r.id,
        reference: r.reference,
        status: r.status,
        checked: r.checked,
        mismatches: r.mismatches,
        createdBy: r.createdBy,
        createdAt: r.createdAt.toISOString(),
      })),
    };
  });
}

export async function POST() {
  return handle(async () => {
    const admin = await requireAdmin();
    const run = await runReconciliation({ createdBy: admin.email });
    await audit({
      actorId: admin.id,
      actorEmail: admin.email,
      action: "RECONCILIATION_RUN",
      entity: "ReconciliationRun",
      entityId: run.id,
      metadata: { status: run.status, mismatches: run.mismatches, checked: run.checked },
    });
    return {
      id: run.id,
      reference: run.reference,
      status: run.status,
      checked: run.checked,
      mismatches: run.mismatches,
      report: parseReport(run.report),
    };
  });
}
