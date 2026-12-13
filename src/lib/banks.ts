export type Bank = {
  code: string;
  name: string;
  short: string;
  kind: "BANK" | "WALLET";
  mode: "SANDBOX" | "SIMULATED";
  color: string;
};

/** Pakistani bank and wallet directory. Where no authorised sandbox API is
 * connected, transfers are executed by the SIMULATED adapter and labelled so. */
export const BANKS: Bank[] = [
  { code: "HBL", name: "Habib Bank Limited", short: "HBL", kind: "BANK", mode: "SIMULATED", color: "#00A651" },
  { code: "UBL", name: "United Bank Limited", short: "UBL", kind: "BANK", mode: "SIMULATED", color: "#0057A0" },
  { code: "MCB", name: "MCB Bank", short: "MCB", kind: "BANK", mode: "SIMULATED", color: "#8C1D40" },
  { code: "ABL", name: "Allied Bank", short: "ABL", kind: "BANK", mode: "SIMULATED", color: "#0D5C63" },
  { code: "BAFL", name: "Bank Alfalah", short: "Alfalah", kind: "BANK", mode: "SIMULATED", color: "#C8102E" },
  { code: "MEZAN", name: "Meezan Bank", short: "Meezan", kind: "BANK", mode: "SIMULATED", color: "#6A1B4D" },
  { code: "FAYSAL", name: "Faysal Bank", short: "Faysal", kind: "BANK", mode: "SIMULATED", color: "#B58B2A" },
  { code: "ASKARI", name: "Askari Bank", short: "Askari", kind: "BANK", mode: "SIMULATED", color: "#1F4E79" },
  { code: "BOP", name: "Bank of Punjab", short: "BOP", kind: "BANK", mode: "SIMULATED", color: "#2E7D32" },
  { code: "NBP", name: "National Bank of Pakistan", short: "NBP", kind: "BANK", mode: "SIMULATED", color: "#005A2B" },
  { code: "SCB", name: "Standard Chartered Pakistan", short: "SCB", kind: "BANK", mode: "SIMULATED", color: "#0072AA" },
  { code: "HMB", name: "Habib Metropolitan Bank", short: "HMB", kind: "BANK", mode: "SIMULATED", color: "#00857C" },
  { code: "SONERI", name: "Soneri Bank", short: "Soneri", kind: "BANK", mode: "SIMULATED", color: "#B8860B" },
  { code: "JS", name: "JS Bank", short: "JS", kind: "BANK", mode: "SIMULATED", color: "#1B5E20" },
  { code: "BIPL", name: "BankIslami", short: "BankIslami", kind: "BANK", mode: "SIMULATED", color: "#00695C" },
  { code: "DIB", name: "Dubai Islamic Bank Pakistan", short: "DIB", kind: "BANK", mode: "SIMULATED", color: "#0F6E56" },
  { code: "SAMBA", name: "Samba Bank", short: "Samba", kind: "BANK", mode: "SIMULATED", color: "#4A148C" },
  { code: "SINDH", name: "Sindh Bank", short: "Sindh", kind: "BANK", mode: "SIMULATED", color: "#7B1FA2" },
  { code: "BOK", name: "Bank of Khyber", short: "BOK", kind: "BANK", mode: "SIMULATED", color: "#1565C0" },
  { code: "EASYPAISA", name: "Easypaisa", short: "Easypaisa", kind: "WALLET", mode: "SIMULATED", color: "#5DBD3F" },
  { code: "JAZZCASH", name: "JazzCash", short: "JazzCash", kind: "WALLET", mode: "SIMULATED", color: "#E4002B" },
];

export function findBank(code: string) {
  return BANKS.find((b) => b.code === code);
}

export type Biller = {
  code: string;
  name: string;
  category: "ELECTRICITY" | "GAS" | "WATER" | "INTERNET" | "MOBILE" | "GOVERNMENT";
  consumerLabel: string;
  mode: "SANDBOX" | "SIMULATED";
};

export const BILLERS: Biller[] = [
  { code: "IESCO", name: "IESCO", category: "ELECTRICITY", consumerLabel: "Reference number", mode: "SIMULATED" },
  { code: "LESCO", name: "LESCO", category: "ELECTRICITY", consumerLabel: "Reference number", mode: "SIMULATED" },
  { code: "KE", name: "K-Electric", category: "ELECTRICITY", consumerLabel: "Account number", mode: "SIMULATED" },
  { code: "SNGPL", name: "SNGPL", category: "GAS", consumerLabel: "Consumer number", mode: "SIMULATED" },
  { code: "SSGC", name: "SSGC", category: "GAS", consumerLabel: "Consumer number", mode: "SIMULATED" },
  { code: "PTCL", name: "PTCL", category: "INTERNET", consumerLabel: "Phone number", mode: "SIMULATED" },
  { code: "JAZZ", name: "Jazz", category: "MOBILE", consumerLabel: "Mobile number", mode: "SIMULATED" },
  { code: "ZONG", name: "Zong", category: "MOBILE", consumerLabel: "Mobile number", mode: "SIMULATED" },
  { code: "UFONE", name: "Ufone", category: "MOBILE", consumerLabel: "Mobile number", mode: "SIMULATED" },
  { code: "TELENOR", name: "Telenor", category: "MOBILE", consumerLabel: "Mobile number", mode: "SIMULATED" },
  { code: "WASA", name: "Water & Sanitation Agency", category: "WATER", consumerLabel: "Connection ID", mode: "SIMULATED" },
  { code: "GOVT", name: "Government receipts", category: "GOVERNMENT", consumerLabel: "Challan number", mode: "SIMULATED" },
];

export const TOPUP_OPERATORS = ["Jazz", "Zong", "Ufone", "Telenor"];
export const TOPUP_AMOUNTS = [100, 250, 500, 1000, 2000];

export const TRANSFER_PURPOSES = [
  "Family support",
  "Salary payment",
  "Rent",
  "Utility payment",
  "Education fee",
  "Business payment",
  "Own account",
];

export const CARD_TIERS = {
  CLASSIC: { label: "Classic", dailyLimit: 100000, monthlyLimit: 2000000, color: "#17E69A" },
  GOLD: { label: "Gold", dailyLimit: 250000, monthlyLimit: 5000000, color: "#A7F3D6" },
  PLATINUM: { label: "Platinum", dailyLimit: 500000, monthlyLimit: 10000000, color: "#C9D3CE" },
} as const;

export type CardTier = keyof typeof CARD_TIERS;
