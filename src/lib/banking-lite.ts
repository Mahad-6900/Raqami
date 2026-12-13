/**
 * Fee and limit constants shared by the transfer UI and the API validation.
 * Kept free of database imports so it can be unit tested.
 */
export const LIMITS = {
  minTransferMinor: 100n,
  maxTransferMinor: 50_000_000n,
  otpThresholdMinor: 5_000_000n,
  bankFeeMinor: 2_500n,
  walletFeeMinor: 0n,
};

export function transferFeeMinor(channel: "WALLET" | "BANK" | "WALLET_PROVIDER") {
  return channel === "BANK" ? LIMITS.bankFeeMinor : LIMITS.walletFeeMinor;
}
