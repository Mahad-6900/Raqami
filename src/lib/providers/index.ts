/**
 * Provider adapter layer for authorised partner integrations.
 *
 * Every adapter returns an explicit status. A simulated adapter never reports
 * a settled payment. A real adapter must be added with partner credentials and
 * signature verification before it can return SETTLED.
 */
export type ProviderKind = "BANK" | "WALLET" | "RAAST" | "BILLER" | "CARD" | "KYC" | "SMS" | "EMAIL";

export type ProviderStatus = "SIMULATED" | "SANDBOX" | "LIVE";

export type TransferRequest = {
  amountMinor: bigint;
  currency: "PKR";
  recipientAccount: string;
  recipientTitle: string;
  reference: string;
  idempotencyKey: string;
};

export type TransferOutcome =
  | { status: "COMPLETED"; providerReference: string; mode: ProviderStatus }
  | { status: "PENDING"; providerReference?: string; mode: ProviderStatus; reason: string }
  | { status: "FAILED"; mode: ProviderStatus; reason: string };

export interface PaymentProviderAdapter {
  readonly code: string;
  readonly kind: ProviderKind;
  readonly mode: ProviderStatus;
  initiateTransfer(input: TransferRequest): Promise<TransferOutcome>;
  verifyWebhook(rawBody: string, signature: string | null): Promise<{ valid: boolean; reason?: string }>;
}

function simulated(code: string, kind: ProviderKind): PaymentProviderAdapter {
  return {
    code,
    kind,
    mode: "SIMULATED",
    async initiateTransfer(input) {
      // A simulated adapter must not claim settlement. The transfer stays
      // pending until an authorised partner confirms it.
      return {
        status: "PENDING",
        mode: "SIMULATED",
        reason: `${code} is not connected. Transfer ${input.reference} is pending partner confirmation.`,
      };
    },
    async verifyWebhook() {
      return { valid: false, reason: "No signing secret is configured for this provider." };
    },
  };
}

export const EASYPAISA = simulated("EASYPAISA", "WALLET");
export const JAZZCASH = simulated("JAZZCASH", "WALLET");
export const RAAST = simulated("RAAST", "RAAST");

const ADAPTERS: Record<string, PaymentProviderAdapter> = {
  EASYPAISA,
  JAZZCASH,
  RAAST,
};

export function getAdapter(code: string): PaymentProviderAdapter | null {
  return ADAPTERS[code.toUpperCase()] ?? null;
}

export function adapterMode(code: string): ProviderStatus {
  return getAdapter(code)?.mode ?? "SIMULATED";
}
