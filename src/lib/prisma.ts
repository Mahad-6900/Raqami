import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

// SQLite defaults to a rollback journal that serialises every reader behind a
// writer. WAL lets reads continue during a write and a busy timeout makes
// concurrent requests wait briefly instead of failing. Both are no-ops on
// PostgreSQL, so this stays safe if the datasource is switched later.
if ((process.env.DATABASE_URL ?? "").startsWith("file:")) {
  prisma
    .$queryRawUnsafe("PRAGMA journal_mode=WAL")
    .catch(() => undefined)
    .then(() => prisma.$queryRawUnsafe("PRAGMA busy_timeout=5000"))
    .catch(() => undefined);
}
