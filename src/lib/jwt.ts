
import { SignJWT, jwtVerify, type JWTPayload } from "jose";

const encoder = new TextEncoder();

const ACCESS_TTL = "1h";
const REFRESH_TTL_DAYS = 7;

function accessSecret() {
  const secret = process.env.JWT_ACCESS_SECRET?.trim();

  if (!secret && process.env.NODE_ENV === "production") {
    throw new Error("JWT_ACCESS_SECRET is required in production.");
  }

  return encoder.encode(secret || "raqami-dev-access");
}

function refreshSecret() {
  const secret = process.env.JWT_REFRESH_SECRET?.trim();

  if (!secret && process.env.NODE_ENV === "production") {
    throw new Error("JWT_REFRESH_SECRET is required in production.");
  }

  return encoder.encode(secret || "raqami-dev-refresh");
}

export type Role = "CUSTOMER" | "ADMIN" | "AGENT";

export type AccessClaims = JWTPayload & {
  sub: string;
  email: string;
  role: Role;
  name: string;
  sid: string;
};

export async function signAccessToken(payload: {
  userId: string;
  email: string;
  role: Role;
  name: string;
  sessionId: string;
}): Promise<string> {
  return new SignJWT({
    email: payload.email,
    role: payload.role,
    name: payload.name,
    sid: payload.sessionId,
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(payload.userId)
    .setIssuedAt()
    .setIssuer("raqami")
    .setAudience("raqami-web")
    .setExpirationTime(ACCESS_TTL)
    .sign(accessSecret());
}

export async function signRefreshToken(
  userId: string,
  sessionId: string
): Promise<string> {
  return new SignJWT({ sid: sessionId })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(userId)
    .setIssuedAt()
    .setIssuer("raqami")
    .setExpirationTime(`${REFRESH_TTL_DAYS}d`)
    .sign(refreshSecret());
}

export async function verifyAccessToken(
  token: string
): Promise<AccessClaims | null> {
  try {
    const { payload } = await jwtVerify(token, accessSecret(), {
      issuer: "raqami",
      audience: "raqami-web",
    });

    return payload as AccessClaims;
  } catch {
    return null;
  }
}

export async function verifyRefreshToken(
  token: string
): Promise<{ sub: string; sid: string } | null> {
  try {
    const { payload } = await jwtVerify(token, refreshSecret(), {
      issuer: "raqami",
    });

    if (!payload.sub || typeof payload.sid !== "string") {
      return null;
    }

    return {
      sub: payload.sub,
      sid: payload.sid,
    };
  } catch {
    return null;
  }
}

export const REFRESH_TTL_MS =
  REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000;
