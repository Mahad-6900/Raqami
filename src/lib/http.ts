
import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { HttpError, requestMeta } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export function ok<T>(data: T, status = 200) {
  return NextResponse.json({ ok: true, data }, { status });
}

export function fail(
  message: string,
  status = 400,
  extra?: Record<string, unknown>
) {
  return NextResponse.json(
    { ok: false, error: message, ...extra },
    { status }
  );
}

/** Wrap a route handler: uniform error mapping for validation and auth errors. */
export async function handle<T>(fn: () => Promise<T>) {
  try {
    const data = await fn();

    if (data instanceof NextResponse) return data;

    return ok(data);
  } catch (error) {
    if (error instanceof HttpError) {
      return fail(error.message, error.status);
    }

    if (error instanceof ZodError) {
      return fail(error.issues[0]?.message ?? "Invalid input.", 422, {
        issues: error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const message =
      error instanceof Error ? error.message : "Unexpected server error.";

    console.error("[api] Unexpected error:", error);

    if (process.env.NODE_ENV === "production") {
      return fail("An unexpected server error occurred.", 500);
    }

    const isBiz =
      /balance|limit|duplicate|invalid|not found|pin|insufficient|already|required/i.test(
        message
      );

    return fail(message, isBiz ? 400 : 500);
  }
}

export async function parseBody<T>(
  request: Request,
  schema: ZodType<T>
): Promise<T> {
  let raw: unknown;

  try {
    raw = await request.json();
  } catch {
    throw new HttpError(400, "A JSON body is required.");
  }

  return schema.parse(raw);
}

/** Simple in-memory fixed-window rate limiter (per process). */
const buckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(
  key: string,
  limit = 20,
  windowMs = 60_000
) {
  const now = Date.now();
  const bucket = buckets.get(key);

  if (!bucket || bucket.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }

  bucket.count += 1;

  if (bucket.count > limit) {
    throw new HttpError(
      429,
      "Too many requests. Please wait a moment and try again."
    );
  }
}

export async function enforceRateLimit(scope: string, limit = 20) {
  const meta = await requestMeta();
  rateLimit(`${scope}:${meta.ip}`, limit);
}

export async function audit(input: {
  actorId?: string | null;
  actorEmail: string;
  action: string;
  entity: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
}) {
  const meta = await requestMeta();

  await prisma.auditLog.create({
    data: {
      actorId: input.actorId ?? null,
      actorEmail: input.actorEmail,
      action: input.action,
      entity: input.entity,
      entityId: input.entityId ?? null,
      ip: meta.ip,
      metadata: input.metadata ? JSON.stringify(input.metadata) : null,
    },
  });
}
