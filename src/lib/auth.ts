import { cookies, headers } from "next/headers";
import { prisma } from "@/lib/prisma";
import {
  REFRESH_TTL_MS,
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  type Role,
} from "@/lib/jwt";
import { randomToken, sha256 } from "@/lib/crypto";

export const ACCESS_COOKIE = "raqami_at";
export const REFRESH_COOKIE = "raqami_rt";

// When the app is shown inside an embedded preview frame it is a third-party
// context, so Lax cookies are dropped and every sign-in loops back to /login.
// AUTH_COOKIE_CROSS_SITE switches to SameSite=None + Secure for that setup only.
// Secure cookies are ignored over plain HTTP, so the scheme is checked per request.
const crossSite = process.env.AUTH_COOKIE_CROSS_SITE === "true";

async function cookieBase() {
  const h = await headers();
  const proto = (h.get("x-forwarded-proto") ?? "").split(",")[0]?.trim();
  const secure = proto === "https" || process.env.AUTH_COOKIE_SECURE === "true";
  return {
    httpOnly: true,
    sameSite: (crossSite && secure ? "none" : "lax") as "none" | "lax",
    path: "/",
    secure,
  };
}

export type SessionUser = {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  status: string;
  sessionId: string;
};

export async function requestMeta() {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for");
  return {
    ip: forwarded?.split(",")[0]?.trim() ?? h.get("x-real-ip") ?? "127.0.0.1",
    userAgent: h.get("user-agent") ?? "unknown",
  };
}

/** Create a new session row and write both auth cookies. */
export async function createSession(user: {
  id: string;
  email: string;
  fullName: string;
  role: string;
}) {
  const meta = await requestMeta();
  const refreshToken = randomToken(32);
  const session = await prisma.session.create({
    data: {
      userId: user.id,
      refreshTokenHash: sha256(refreshToken),
      userAgent: meta.userAgent,
      ip: meta.ip,
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
    },
  });

  const access = await signAccessToken({
    userId: user.id,
    email: user.email,
    role: user.role as Role,
    name: user.fullName,
    sessionId: session.id,
  });

  const jar = await cookies();
  const opts = await cookieBase();
  jar.set(ACCESS_COOKIE, access, { ...opts, maxAge: 60 * 60 });
  jar.set(REFRESH_COOKIE, refreshToken, { ...opts, maxAge: REFRESH_TTL_MS / 1000 });

  await prisma.loginHistory.create({
    data: { userId: user.id, ip: meta.ip, userAgent: meta.userAgent, success: true },
  });

  return session;
}

/** Refresh token rotation: the old refresh token is revoked and replaced. */
export async function rotateSession(): Promise<boolean> {
  const jar = await cookies();
  const token = jar.get(REFRESH_COOKIE)?.value;
  if (!token) return false;

  const claims = await verifyRefreshToken(token);
  if (!claims) return false;

  const session = await prisma.session.findUnique({ where: { id: claims.sid } });
  if (!session || session.revokedAt || session.expiresAt < new Date()) return false;
  if (session.refreshTokenHash !== sha256(token)) {
    // Token reuse: revoke the whole session.
    await prisma.session.update({ where: { id: session.id }, data: { revokedAt: new Date() } });
    return false;
  }

  const user = await prisma.user.findUnique({ where: { id: session.userId } });
  if (!user || user.status !== "ACTIVE") return false;

  const newRefresh = randomToken(32);
  await prisma.session.update({
    where: { id: session.id },
    data: {
      refreshTokenHash: sha256(newRefresh),
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
    },
  });

  const access = await signAccessToken({
    userId: user.id,
    email: user.email,
    role: user.role as Role,
    name: user.fullName,
    sessionId: session.id,
  });

  const opts = await cookieBase();
  jar.set(ACCESS_COOKIE, access, { ...opts, maxAge: 60 * 60 });
  jar.set(REFRESH_COOKIE, newRefresh, { ...opts, maxAge: REFRESH_TTL_MS / 1000 });
  return true;
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(REFRESH_COOKIE)?.value;
  if (token) {
    const claims = await verifyRefreshToken(token);
    if (claims) {
      await prisma.session.updateMany({
        where: { id: claims.sid },
        data: { revokedAt: new Date() },
      });
    }
  }
  jar.delete(ACCESS_COOKIE);
  jar.delete(REFRESH_COOKIE);
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  const token = jar.get(ACCESS_COOKIE)?.value;
  if (!token) return null;
  const claims = await verifyAccessToken(token);
  if (!claims) return null;

  // Read only the columns needed for authorisation. The previous include also
  // loaded password and PIN hashes on every API request.
  const session = await prisma.session.findUnique({
    where: { id: claims.sid },
    select: {
      id: true,
      revokedAt: true,
      expiresAt: true,
      user: {
        select: { id: true, email: true, fullName: true, role: true, status: true },
      },
    },
  });
  if (!session || session.revokedAt || session.expiresAt < new Date()) return null;
  if (session.user.status !== "ACTIVE") return null;

  return {
    id: session.user.id,
    email: session.user.email,
    fullName: session.user.fullName,
    role: session.user.role as Role,
    status: session.user.status,
    sessionId: session.id,
  };
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw new HttpError(401, "You must sign in to continue.");
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "ADMIN") throw new HttpError(403, "Admin access required.");
  return user;
}

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
