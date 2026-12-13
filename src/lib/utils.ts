import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** PKR is stored in integer paisa (minor units). 1 rupee = 100 paisa. */
export function toMinor(rupees: number): bigint {
  return BigInt(Math.round(rupees * 100));
}

export function toRupees(minor: bigint | number | string): number {
  return Number(minor) / 100;
}

export function formatPKR(minor: bigint | number | string, opts?: { compact?: boolean }): string {
  const value = toRupees(minor);
  if (opts?.compact && Math.abs(value) >= 1000) {
    return `PKR ${(value / 1000).toFixed(value >= 100000 ? 0 : 1)}k`;
  }
  return `PKR ${value.toLocaleString("en-PK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatNumber(minor: bigint | number | string): string {
  return toRupees(minor).toLocaleString("en-PK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/** Parse a user supplied rupee string into minor units, safely. */
export function parseAmountToMinor(input: string): bigint {
  const cleaned = input.replace(/[^0-9.]/g, "");
  if (!cleaned) return BigInt(0);
  const [whole, fraction = ""] = cleaned.split(".");
  const paisa = (fraction + "00").slice(0, 2);
  return BigInt(whole || "0") * BigInt(100) + BigInt(paisa);
}

export function formatDate(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleDateString("en-PK", { day: "2-digit", month: "short", year: "numeric" });
}

export function formatDateTime(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleString("en-PK", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function maskAccount(accountNumber: string): string {
  return `•••• ${accountNumber.slice(-4)}`;
}

export function reference(prefix = "RQ"): string {
  const stamp = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${prefix}-${stamp}${rand}`;
}

export function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}
