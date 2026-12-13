import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/auth";
import { hashPin, verifyPin } from "@/lib/crypto";

const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

/**
 * Verify a transaction PIN with a persistent attempt counter. Five wrong
 * attempts lock PIN-authorized actions for fifteen minutes.
 */
export async function verifyPinOrThrow(userId: string, pin: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { pinHash: true, pinAttempts: true, pinLockedUntil: true },
  });
  if (!user) throw new HttpError(404, "Customer not found.");
  if (!user.pinHash) throw new HttpError(400, "Set a transaction PIN first.");
  if (user.pinLockedUntil && user.pinLockedUntil > new Date()) {
    const minutes = Math.max(1, Math.ceil((user.pinLockedUntil.getTime() - Date.now()) / 60000));
    throw new HttpError(423, `Too many wrong PIN attempts. Try again in ${minutes} minute(s).`);
  }

  if (!verifyPin(pin, user.pinHash)) {
    const attempts = user.pinAttempts + 1;
    const lock = attempts >= MAX_ATTEMPTS ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null;
    await prisma.user.update({
      where: { id: userId },
      data: { pinAttempts: lock ? 0 : attempts, pinLockedUntil: lock },
    });
    throw new HttpError(
      lock ? 423 : 400,
      lock
        ? `Too many wrong PIN attempts. PIN locked for ${LOCK_MINUTES} minutes.`
        : `Invalid transaction PIN. ${MAX_ATTEMPTS - attempts} attempt(s) left.`
    );
  }

  if (user.pinAttempts || user.pinLockedUntil) {
    await prisma.user.update({
      where: { id: userId },
      data: { pinAttempts: 0, pinLockedUntil: null },
    });
  }
}

export async function setTransactionPin(userId: string, newPin: string, currentPin?: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { pinHash: true },
  });
  if (!user) throw new HttpError(404, "Customer not found.");
  if (user.pinHash) {
    if (!currentPin) throw new HttpError(400, "Enter your current transaction PIN.");
    await verifyPinOrThrow(userId, currentPin);
  }
  await prisma.user.update({
    where: { id: userId },
    data: { pinHash: hashPin(newPin), pinAttempts: 0, pinLockedUntil: null },
  });
}
