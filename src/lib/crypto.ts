import { createHash, createHmac, randomBytes, scrypt, scryptSync, timingSafeEqual } from "node:crypto";

const SCRYPT_KEYLEN = 64;

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, SCRYPT_KEYLEN).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, stored: string | null | undefined): boolean {
  if (!stored) return false;
  const [scheme, salt, hash] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !hash) return false;
  const derived = scryptSync(password, salt, SCRYPT_KEYLEN);
  const expected = Buffer.from(hash, "hex");
  if (expected.length !== derived.length) return false;
  return timingSafeEqual(derived, expected);
}

/**
 * Same check as verifyPassword, but off the event loop. scrypt takes about
 * 50-100 ms of CPU; the blocking version stalled every other request on the
 * server during a sign-in.
 */
export function verifyPasswordAsync(password: string, stored: string | null | undefined): Promise<boolean> {
  return new Promise((resolve) => {
    if (!stored) return resolve(false);
    const [scheme, salt, hash] = stored.split("$");
    if (scheme !== "scrypt" || !salt || !hash) return resolve(false);
    scrypt(password, salt, SCRYPT_KEYLEN, (error, derived) => {
      if (error) return resolve(false);
      const expected = Buffer.from(hash, "hex");
      if (expected.length !== derived.length) return resolve(false);
      resolve(timingSafeEqual(derived, expected));
    });
  });
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export function hashOtp(code: string, userId: string): string {
  return createHmac("sha256", process.env.JWT_REFRESH_SECRET ?? "dev").update(`${userId}:${code}`).digest("hex");
}

export function verifyOtpCode(code: string, userId: string, stored: string): boolean {
  const computed = hashOtp(code, userId);
  if (computed.length !== stored.length) return false;
  return timingSafeEqual(Buffer.from(computed), Buffer.from(stored));
}

export function sixDigitCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

/** Demo transaction PIN hash (4 digits). */
export function hashPin(pin: string): string {
  return `pin$${createHmac("sha256", process.env.JWT_ACCESS_SECRET ?? "dev").update(pin).digest("hex")}`;
}

export function verifyPin(pin: string, stored: string | null | undefined): boolean {
  if (!stored) return false;
  return stored === hashPin(pin);
}
