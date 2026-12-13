/**
 * RAQAMI seed data.
 * All data here is DEMO data. Card numbers are masked placeholders and no
 * real payment credential is created.
 */
import { PrismaClient } from "@prisma/client";
import { createHmac, randomBytes, scryptSync } from "node:crypto";

const prisma = new PrismaClient();

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

function hashPin(pin: string): string {
  return `pin$${createHmac("sha256", process.env.JWT_ACCESS_SECRET ?? "raqami-demo-access-secret-change-me-2f9c1a7b4e")
    .update(pin)
    .digest("hex")}`;
}

const CHART = [
  { code: "1000", name: "Bank settlement / nostro", type: "ASSET" },
  { code: "1100", name: "Card clearing", type: "ASSET" },
  { code: "1200", name: "Refund clearing", type: "ASSET" },
  { code: "1300", name: "Agent cash settlement", type: "ASSET" },
  { code: "1400", name: "Merchant settlement", type: "ASSET" },
  { code: "2100", name: "Biller payable", type: "LIABILITY" },
  { code: "4000", name: "Fee income", type: "INCOME" },
  { code: "5000", name: "Interest expense", type: "EXPENSE" },
  { code: "5100", name: "Rewards and cashback expense", type: "EXPENSE" },
];

const BANKS = [
  ["HBL", "Habib Bank Limited", "BANK", "#00A651", 140],
  ["UBL", "United Bank Limited", "BANK", "#0057A0", 165],
  ["MCB", "MCB Bank", "BANK", "#8C1D40", 180],
  ["ABL", "Allied Bank", "BANK", "#0D5C63", 210],
  ["BAFL", "Bank Alfalah", "BANK", "#C8102E", 150],
  ["MEZAN", "Meezan Bank", "BANK", "#6A1B4D", 130],
  ["FAYSAL", "Faysal Bank", "BANK", "#B58B2A", 220],
  ["ASKARI", "Askari Bank", "BANK", "#1F4E79", 240],
  ["BOP", "Bank of Punjab", "BANK", "#2E7D32", 260],
  ["NBP", "National Bank of Pakistan", "BANK", "#005A2B", 280],
  ["SCB", "Standard Chartered Pakistan", "BANK", "#0072AA", 190],
  ["HMB", "Habib Metropolitan Bank", "BANK", "#00857C", 230],
  ["SONERI", "Soneri Bank", "BANK", "#B8860B", 250],
  ["JS", "JS Bank", "BANK", "#1B5E20", 275],
  ["BIPL", "BankIslami", "BANK", "#00695C", 200],
  ["DIB", "Dubai Islamic Bank Pakistan", "BANK", "#0F6E56", 300],
  ["SAMBA", "Samba Bank", "BANK", "#4A148C", 320],
  ["SINDH", "Sindh Bank", "BANK", "#7B1FA2", 340],
  ["BOK", "Bank of Khyber", "BANK", "#1565C0", 310],
  ["EASYPAISA", "Easypaisa", "WALLET", "#5DBD3F", 120],
  ["JAZZCASH", "JazzCash", "WALLET", "#E4002B", 125],
] as const;

const PROVIDERS = [
  ["IESCO", "IESCO", "ELECTRICITY"],
  ["LESCO", "LESCO", "ELECTRICITY"],
  ["KE", "K-Electric", "ELECTRICITY"],
  ["SNGPL", "SNGPL", "GAS"],
  ["SSGC", "SSGC", "GAS"],
  ["PTCL", "PTCL", "INTERNET"],
  ["JAZZ", "Jazz", "MOBILE"],
  ["ZONG", "Zong", "MOBILE"],
  ["UFONE", "Ufone", "MOBILE"],
  ["TELENOR", "Telenor", "MOBILE"],
  ["WASA", "Water & Sanitation Agency", "WATER"],
  ["GOVT", "Government receipts", "GOVERNMENT"],
] as const;

type LedgerLine = { code: string; debit: bigint; credit: bigint };

async function journal(transactionId: string, description: string, lines: LedgerLine[], postedAt: Date) {
  const codes = new Set(lines.map((l) => l.code));
  const accounts = await prisma.ledgerAccount.findMany({ where: { code: { in: [...codes] } } });
  const map = new Map(accounts.map((a) => [a.code, a.id]));
  await prisma.journalEntry.create({
    data: {
      transactionId,
      description,
      postedAt,
      lines: {
        create: lines.map((l) => ({
          ledgerAccountId: map.get(l.code)!,
          debitMinor: l.debit,
          creditMinor: l.credit,
        })),
      },
    },
  });
}

function ref(prefix: string, i: number, day: Date) {
  return `${prefix}-${day.getFullYear()}${String(day.getMonth() + 1).padStart(2, "0")}${String(
    day.getDate()
  ).padStart(2, "0")}-${String(i).padStart(4, "0")}`;
}

async function main() {
  console.log("Seeding RAQAMI data...");

  await prisma.ticketMessage.deleteMany();
  await prisma.dispute.deleteMany();
  await prisma.supportTicket.deleteMany();
  await prisma.campaignRedemption.deleteMany();
  await prisma.rewardTransaction.deleteMany();
  await prisma.campaign.deleteMany();
  await prisma.rewardAccount.deleteMany();
  await prisma.savingsContribution.deleteMany();
  await prisma.savingsGoal.deleteMany();
  await prisma.cashRequest.deleteMany();
  await prisma.agent.deleteMany();
  await prisma.qrPayment.deleteMany();
  await prisma.merchant.deleteMany();
  await prisma.qrRequest.deleteMany();
  await prisma.scheduledPayment.deleteMany();
  await prisma.budget.deleteMany();
  await prisma.journalLine.deleteMany();
  await prisma.journalEntry.deleteMany();
  await prisma.cardTransaction.deleteMany();
  await prisma.transaction.deleteMany();
  await prisma.cardApplication.deleteMany();
  await prisma.debitCard.deleteMany();
  await prisma.beneficiary.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.kycRecord.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.loginHistory.deleteMany();
  await prisma.session.deleteMany();
  await prisma.otpRecord.deleteMany();
  await prisma.ledgerAccount.deleteMany();
  await prisma.wallet.deleteMany();
  await prisma.profile.deleteMany();
  await prisma.bankIntegration.deleteMany();
  await prisma.paymentProvider.deleteMany();
  await prisma.exchangeRate.deleteMany();
  await prisma.webhookEvent.deleteMany();
  await prisma.user.deleteMany();

  for (const account of CHART) {
    await prisma.ledgerAccount.create({ data: account });
  }

  for (const [code, name, kind, color, latency] of BANKS) {
    await prisma.bankIntegration.create({
      data: {
        bankCode: code,
        bankName: name,
        kind,
        mode: "SIMULATED",
        status: latency > 300 ? "DEGRADED" : "CONNECTED",
        latencyMs: latency,
        logoColor: color,
      },
    });
  }

  for (const [code, name, category] of PROVIDERS) {
    await prisma.paymentProvider.create({
      data: { code, name, category, mode: "SIMULATED", status: "ACTIVE" },
    });
  }

  const rates: Array<[string, string, number]> = [
    ["USD", "PKR", 278.5],
    ["GBP", "PKR", 352.4],
    ["EUR", "PKR", 301.1],
    ["AED", "PKR", 75.8],
    ["SAR", "PKR", 74.2],
  ];
  for (const [base, quote, rate] of rates) {
    await prisma.exchangeRate.create({ data: { base, quote, rate } });
  }

  // --- Admin -----------------------------------------------------------------
  await prisma.user.create({
    data: {
      email: process.env.SEED_ADMIN_EMAIL ?? "admin@raqami.pk",
      passwordHash: hashPassword(process.env.SEED_ADMIN_PASSWORD ?? "Admin@12345"),
      fullName: "Bilal Ahmed",
      phone: "+92 300 0000001",
      role: "ADMIN",
      emailVerified: true,
      twoFactorEnabled: true,
      pinHash: hashPin("1234"),
      profile: { create: { city: "Karachi", occupation: "Head of Operations" } },
    },
  });

  // --- Customers -------------------------------------------------------------
  const customerDefs = [
    { name: "Ayesha Khan", email: process.env.SEED_CUSTOMER_EMAIL ?? "ayesha@raqami.pk", city: "Karachi", balance: 0, demo: true },
    { name: "Hassan Raza", email: "hassan@raqami.pk", city: "Lahore", balance: 185_000, demo: false },
    { name: "Fatima Noor", email: "fatima@raqami.pk", city: "Islamabad", balance: 92_500, demo: false },
    { name: "Usman Tariq", email: "usman@raqami.pk", city: "Faisalabad", balance: 47_300, demo: false },
    { name: "Zainab Iqbal", email: "zainab@raqami.pk", city: "Multan", balance: 310_000, demo: false },
    { name: "Ali Hamza", email: "ali@raqami.pk", city: "Karachi", balance: 12_750, demo: false },
    { name: "Sana Malik", email: "sana@raqami.pk", city: "Peshawar", balance: 64_900, demo: false },
    { name: "Bilal Sheikh", email: "bilal@raqami.pk", city: "Quetta", balance: 0, demo: false },
  ];

  const customers = [];
  for (let i = 0; i < customerDefs.length; i++) {
    const def = customerDefs[i];
    const accountNumber = `0110${String(10000000 + i * 137)}`;
    const iban = `PK36RAQM${String(9000000000 + i * 977)}`;
    const user = await prisma.user.create({
      data: {
        email: def.email,
        passwordHash: hashPassword(
          def.demo ? process.env.SEED_CUSTOMER_PASSWORD ?? "Customer@123" : "Customer@123"
        ),
        fullName: def.name,
        phone: `+92 3${String(20 + i)} ${String(1000000 + i * 4321)}`,
        role: "CUSTOMER",
        emailVerified: true,
        pinHash: hashPin("1234"),
        profile: {
          create: {
            cnic: `42101-${String(1234567 + i * 13)}-${(i % 9) + 1}`,
            dob: `199${i % 10}-0${(i % 9) + 1}-1${i % 9}`,
            address: `House ${12 + i}, Block B`,
            city: def.city,
            occupation: ["Product Designer", "Software Engineer", "Teacher", "Doctor", "Trader", "Student", "Banker", "Engineer"][i],
            monthlyIncomeMinor: BigInt(250_000 + i * 45_000) * 100n,
          },
        },
        kyc: {
          create: {
            cnic: `42101-${String(1234567 + i * 13)}-${(i % 9) + 1}`,
            fullName: def.name,
            dob: `199${i % 10}-0${(i % 9) + 1}-1${i % 9}`,
            address: `House ${12 + i}, Block B, ${def.city}`,
            status: def.demo || i < 4 ? "VERIFIED" : "PENDING",
            reviewedBy: i < 4 ? "admin@raqami.pk" : null,
            reviewedAt: i < 4 ? new Date() : null,
          },
        },
        wallet: {
          create: {
            accountNumber,
            iban,
            currency: "PKR",
            balanceMinor: 0n,
            availableMinor: 0n,
            dailyLimitMinor: 50_000_000n,
          },
        },
      },
      include: { wallet: true },
    });

    const wallet = user.wallet!;
    const ledger = await prisma.ledgerAccount.create({
      data: {
        code: `2000:${accountNumber}`,
        name: `Customer deposit ${accountNumber}`,
        type: "LIABILITY",
        walletId: wallet.id,
      },
    });
    customers.push({ user, wallet, ledger });

    // Opening funding, posted through the ledger.
    const openingMinor = BigInt(def.demo ? 850_000 : def.balance || 25_000) * 100n;
    const openingDate = new Date();
    openingDate.setMonth(openingDate.getMonth() - 7);
    const openingTx = await prisma.transaction.create({
      data: {
        reference: ref("DEP", 9000 + i, openingDate),
        userId: user.id,
        type: "DEPOSIT",
        direction: "CREDIT",
        status: "COMPLETED",
        amountMinor: openingMinor,
        channel: "ADMIN",
        counterpartyName: "Opening balance",
        description: "Account opening deposit",
        createdAt: openingDate,
        completedAt: openingDate,
      },
    });
    await journal(
      openingTx.id,
      `Opening deposit ${openingTx.reference}`,
      [
        { code: "1000", debit: openingMinor, credit: 0n },
        { code: ledger.code, debit: 0n, credit: openingMinor },
      ],
      openingDate
    );
    await prisma.wallet.update({
      where: { id: wallet.id },
      data: { balanceMinor: openingMinor, availableMinor: openingMinor },
    });
  }

  // --- Demo customer activity ------------------------------------------------
  const demo = customers[0];
  const walletLedger = demo.ledger.code;

  const billsMeta = [
    ["KE", "K-Electric", 8_450],
    ["SNGPL", "SNGPL", 3_120],
    ["PTCL", "PTCL", 4_599],
    ["JAZZ", "Jazz top-up", 1_000],
  ] as const;

  let runningBalance = BigInt(850_000) * 100n;
  let seq = 0;

  type Line = {
    day: number; // days ago
    type: string;
    direction: "DEBIT" | "CREDIT";
    amount: number;
    description: string;
    counterparty: string;
    account?: string;
    bank?: string;
    channel: string;
    creditLedger: string;
    fee?: number;
    status?: string;
  };

  const history: Line[] = [
    { day: 150, type: "DEPOSIT", direction: "CREDIT", amount: 285_000, description: "Monthly salary - Techlogix", counterparty: "Techlogix Pvt Ltd", bank: "HBL", channel: "BANK", creditLedger: "1000" },
    { day: 146, type: "TRANSFER", direction: "DEBIT", amount: 45_000, description: "Rent payment", counterparty: "Imran Properties", account: "0123456789012", bank: "Meezan Bank", channel: "BANK", creditLedger: "1000", fee: 25 },
    { day: 138, type: "BILL", direction: "DEBIT", amount: 8_450, description: "K-Electric bill", counterparty: "K-Electric", account: "1029384756", bank: "Biller", channel: "BILLER", creditLedger: "2100" },
    { day: 131, type: "TOPUP", direction: "DEBIT", amount: 1_000, description: "Jazz mobile top-up", counterparty: "Jazz", account: "0300 1234567", bank: "Mobile", channel: "BILLER", creditLedger: "2100" },
    { day: 124, type: "TRANSFER", direction: "DEBIT", amount: 12_500, description: "Family support", counterparty: "Rashid Khan", account: "0300 7654321", bank: "Easypaisa", channel: "WALLET_PROVIDER", creditLedger: "2100" },
    { day: 120, type: "CARD", direction: "DEBIT", amount: 6_940, description: "POS purchase - Naheed Supermarket", counterparty: "Naheed Supermarket", bank: "Card", channel: "CARD", creditLedger: "1100" },
    { day: 112, type: "DEPOSIT", direction: "CREDIT", amount: 120_000, description: "Freelance invoice - Upwork", counterparty: "Upwork Escrow", bank: "SCB", channel: "BANK", creditLedger: "1000" },
    { day: 98, type: "BILL", direction: "DEBIT", amount: 3_120, description: "SNGPL gas bill", counterparty: "SNGPL", account: "5566778899", bank: "Biller", channel: "BILLER", creditLedger: "2100" },
    { day: 91, type: "CARD", direction: "DEBIT", amount: 14_800, description: "Online purchase - Daraz", counterparty: "Daraz.pk", bank: "Card", channel: "CARD", creditLedger: "1100" },
    { day: 84, type: "TRANSFER", direction: "DEBIT", amount: 75_000, description: "Car financing instalment", counterparty: "Bank Alfalah Auto", account: "0111998877665", bank: "Bank Alfalah", channel: "BANK", creditLedger: "1000", fee: 25 },
    { day: 75, type: "DEPOSIT", direction: "CREDIT", amount: 285_000, description: "Monthly salary - Techlogix", counterparty: "Techlogix Pvt Ltd", bank: "HBL", channel: "BANK", creditLedger: "1000" },
    { day: 66, type: "BILL", direction: "DEBIT", amount: 4_599, description: "PTCL internet bill", counterparty: "PTCL", account: "02134567890", bank: "Biller", channel: "BILLER", creditLedger: "2100" },
    { day: 58, type: "TRANSFER", direction: "DEBIT", amount: 9_800, description: "School fee", counterparty: "Beaconhouse School", account: "0099887766554", bank: "UBL", channel: "BANK", creditLedger: "1000", fee: 25 },
    { day: 47, type: "CARD", direction: "DEBIT", amount: 2_350, description: "Fuel - Shell Saddar", counterparty: "Shell Pakistan", bank: "Card", channel: "CARD", creditLedger: "1100" },
    { day: 40, type: "BILL", direction: "DEBIT", amount: 9_120, description: "K-Electric bill", counterparty: "K-Electric", account: "1029384756", bank: "Biller", channel: "BILLER", creditLedger: "2100" },
    { day: 33, type: "TRANSFER", direction: "DEBIT", amount: 25_000, description: "Transfer to savings", counterparty: "Ayesha Khan", account: customers[1].wallet.accountNumber, bank: "RAQAMI", channel: "WALLET", creditLedger: "2000:" + customers[1].wallet.accountNumber },
    { day: 21, type: "DEPOSIT", direction: "CREDIT", amount: 285_000, description: "Monthly salary - Techlogix", counterparty: "Techlogix Pvt Ltd", bank: "HBL", channel: "BANK", creditLedger: "1000" },
    { day: 14, type: "CARD", direction: "DEBIT", amount: 18_600, description: "Hotel booking - PC Karachi", counterparty: "Pearl Continental", bank: "Card", channel: "CARD", creditLedger: "1100" },
    { day: 9, type: "BILL", direction: "DEBIT", amount: 1_000, description: "Ufone mobile top-up", counterparty: "Ufone", account: "0333 4567890", bank: "Mobile", channel: "BILLER", creditLedger: "2100" },
    { day: 5, type: "TRANSFER", direction: "DEBIT", amount: 15_000, description: "Family support", counterparty: "Rashid Khan", account: "0300 7654321", bank: "Easypaisa", channel: "WALLET_PROVIDER", creditLedger: "2100" },
    { day: 2, type: "TRANSFER", direction: "DEBIT", amount: 4_500, description: "Grocery split", counterparty: "Hassan Raza", account: customers[1].wallet.accountNumber, bank: "RAQAMI", channel: "WALLET", creditLedger: "2000:" + customers[1].wallet.accountNumber },
    { day: 1, type: "TRANSFER", direction: "DEBIT", amount: 2_000, description: "Pending biller settlement", counterparty: "IESCO", account: "7788990011", bank: "Biller", channel: "BILLER", creditLedger: "2100", status: "PENDING" },
  ];

  for (const line of history) {
    const createdAt = new Date(Date.now() - line.day * 24 * 60 * 60 * 1000);
    const amountMinor = BigInt(Math.round(line.amount * 100));
    const feeMinor = BigInt((line.fee ?? 0) * 100);
    const status = line.status ?? "COMPLETED";
    seq += 1;

    const tx = await prisma.transaction.create({
      data: {
        reference: ref(line.type === "BILL" ? "BL" : line.type === "TOPUP" ? "TP" : line.type === "DEPOSIT" ? "DEP" : "RQ", seq, createdAt),
        userId: demo.user.id,
        type: line.type,
        direction: line.direction,
        status,
        amountMinor,
        feeMinor,
        channel: line.channel,
        counterpartyName: line.counterparty,
        counterpartyAccount: line.account ?? null,
        counterpartyBank: line.bank ?? null,
        description: line.description,
        createdAt,
        completedAt: status === "COMPLETED" ? createdAt : null,
        metadata: JSON.stringify({ mode: "SIMULATED", seed: true }),
      },
    });

    if (status === "COMPLETED") {
      if (line.direction === "DEBIT") {
        runningBalance -= amountMinor + feeMinor;
        const lines: LedgerLine[] = [
          { code: walletLedger, debit: amountMinor, credit: 0n },
          { code: line.creditLedger, debit: 0n, credit: amountMinor },
        ];
        if (feeMinor > 0n) {
          lines.push({ code: walletLedger, debit: feeMinor, credit: 0n });
          lines.push({ code: "4000", debit: 0n, credit: feeMinor });
        }
        await journal(tx.id, `${line.description} ${tx.reference}`, lines, createdAt);

        // Wallet-to-wallet transfers also credit the receiving demo wallet.
        if (line.creditLedger.startsWith("2000:")) {
          const receiver = customers.find((c) => c.ledger.code === line.creditLedger);
          if (receiver) {
            await prisma.wallet.update({
              where: { id: receiver.wallet.id },
              data: {
                balanceMinor: { increment: amountMinor },
                availableMinor: { increment: amountMinor },
              },
            });
          }
        }
      } else {
        runningBalance += amountMinor;
        await journal(
          tx.id,
          `${line.description} ${tx.reference}`,
          [
            { code: line.creditLedger, debit: amountMinor, credit: 0n },
            { code: walletLedger, debit: 0n, credit: amountMinor },
          ],
          createdAt
        );
      }
    }
  }

  await prisma.wallet.update({
    where: { id: demo.wallet.id },
    data: { balanceMinor: runningBalance, availableMinor: runningBalance },
  });

  // Mirror a few transactions onto the other customers for realistic admin data.
  const others = customers.slice(1);
  for (let i = 0; i < others.length; i++) {
    const c = others[i];
    const extra = await prisma.transaction.create({
      data: {
        reference: ref("RQ", 500 + i, new Date()),
        userId: c.user.id,
        type: i % 2 === 0 ? "TRANSFER" : "BILL",
        direction: i % 2 === 0 ? "CREDIT" : "DEBIT",
        status: i === 6 ? "FAILED" : "COMPLETED",
        amountMinor: BigInt((5_000 + i * 3_500) * 100),
        channel: i % 2 === 0 ? "BANK" : "BILLER",
        counterpartyName: i % 2 === 0 ? "Ayesha Khan" : "K-Electric",
        counterpartyBank: i % 2 === 0 ? "RAQAMI" : "Biller",
        description: i % 2 === 0 ? "Received transfer" : "Utility bill",
        failureReason: i === 6 ? "Biller timeout during settlement" : null,
      },
    });
    if (i !== 6) {
      const amt = BigInt((5_000 + i * 3_500) * 100);
      // Keep the wallet balance in step with the ledger entry.
      await prisma.wallet.update({
        where: { id: c.wallet.id },
        data:
          i % 2 === 0
            ? { balanceMinor: { increment: amt }, availableMinor: { increment: amt } }
            : { balanceMinor: { decrement: amt }, availableMinor: { decrement: amt } },
      });
      await journal(
        extra.id,
        `${extra.description} ${extra.reference}`,
        i % 2 === 0
          ? [
              { code: "1000", debit: amt, credit: 0n },
              { code: c.ledger.code, debit: 0n, credit: amt },
            ]
          : [
              { code: c.ledger.code, debit: amt, credit: 0n },
              { code: "2100", debit: 0n, credit: amt },
            ],
        new Date()
      );
    }
  }

  // --- Beneficiaries ---------------------------------------------------------
  await prisma.beneficiary.createMany({
    data: [
      { userId: demo.user.id, displayName: "Hassan Raza", accountTitle: "Hassan Raza", accountNumber: customers[1].wallet.accountNumber, bankCode: "RAQAMI", bankName: "RAQAMI Wallet", kind: "INTERNAL", isFavorite: true },
      { userId: demo.user.id, displayName: "Rashid Khan", accountTitle: "Rashid Khan", accountNumber: "0300 7654321", bankCode: "EASYPAISA", bankName: "Easypaisa", kind: "WALLET", isFavorite: true },
      { userId: demo.user.id, displayName: "Imran Properties", accountTitle: "Imran Properties", accountNumber: "0123456789012", iban: "PK36MEZN0001234567890123", bankCode: "MEZAN", bankName: "Meezan Bank", kind: "BANK" },
      { userId: demo.user.id, displayName: "Beaconhouse School", accountTitle: "Beaconhouse School System", accountNumber: "0099887766554", bankCode: "UBL", bankName: "United Bank Limited", kind: "BANK" },
    ],
  });

  // --- Cards -----------------------------------------------------------------
  const premiumCard = await prisma.debitCard.create({
    data: {
      userId: demo.user.id,
      holderName: "AYESHA KHAN",
      last4: "5678",
      maskedNumber: "•••• •••• •••• 5678",
      expiryMonth: 11,
      expiryYear: 2029,
      network: "VISA",
      cardType: "PHYSICAL",
      tier: "PLATINUM",
      status: "ACTIVE",
      dailyLimitMinor: 50_000_000n,
      monthlyLimitMinor: 1_000_000_000n,
      onlinePayments: true,
      internationalPayments: true,
      contactless: true,
    },
  });

  await prisma.debitCard.create({
    data: {
      userId: demo.user.id,
      holderName: "AYESHA KHAN",
      last4: "2210",
      maskedNumber: "•••• •••• •••• 2210",
      expiryMonth: 5,
      expiryYear: 2028,
      network: "MASTERCARD",
      cardType: "VIRTUAL",
      tier: "CLASSIC",
      status: "FROZEN",
      dailyLimitMinor: 10_000_000n,
      monthlyLimitMinor: 200_000_000n,
      onlinePayments: true,
      internationalPayments: false,
    },
  });

  const cardMerchants = [
    ["Naheed Supermarket", 6_940, 120],
    ["Daraz.pk", 14_800, 91],
    ["Shell Pakistan", 2_350, 47],
    ["Pearl Continental", 18_600, 14],
    ["Foodpanda", 1_890, 6],
  ] as const;
  for (const [merchant, amount, days] of cardMerchants) {
    await prisma.cardTransaction.create({
      data: {
        cardId: premiumCard.id,
        merchant,
        amountMinor: BigInt(amount * 100),
        createdAt: new Date(Date.now() - days * 24 * 60 * 60 * 1000),
      },
    });
  }

  await prisma.cardApplication.create({
    data: {
      userId: demo.user.id,
      fullName: "Ayesha Khan",
      deliveryAddress: "House 12, Block B, Clifton",
      city: "Karachi",
      postalCode: "75600",
      contactNumber: "+92 300 1234567",
      cardType: "PHYSICAL",
      tier: "GOLD",
      status: "UNDER_REVIEW",
      reference: "CARD-2026-0042",
    },
  });

  const otherApplicant = customers[2];
  await prisma.cardApplication.create({
    data: {
      userId: otherApplicant.user.id,
      fullName: otherApplicant.user.fullName,
      deliveryAddress: "Flat 4C, F-11 Markaz",
      city: "Islamabad",
      postalCode: "44000",
      contactNumber: "+92 321 9988776",
      cardType: "VIRTUAL",
      tier: "CLASSIC",
      status: "SUBMITTED",
      reference: "CARD-2026-0043",
    },
  });

  // --- Notifications, login history, audit ----------------------------------
  await prisma.notification.createMany({
    data: [
      { userId: demo.user.id, type: "CARD", title: "Card application under review", body: "Your Gold physical card application CARD-2026-0042 is under review." },
      { userId: demo.user.id, type: "TRANSFER", title: "Transfer completed", body: "PKR 4,500.00 sent to Hassan Raza via RAQAMI wallet." },
      { userId: demo.user.id, type: "SECURITY", title: "New device sign-in", body: "A new Chrome browser signed in from Karachi, Pakistan." },
      { userId: demo.user.id, type: "PAYMENT", title: "Bill payment pending", body: "IESCO payment of PKR 2,000.00 is awaiting biller confirmation." },
      { userId: demo.user.id, type: "INFO", title: "KYC verified", body: "Your identity documents are verified. Limits are now fully active." },
    ],
  });

  for (let i = 0; i < 6; i++) {
    await prisma.loginHistory.create({
      data: {
        userId: demo.user.id,
        ip: `103.255.4.${20 + i}`,
        userAgent: i % 2 === 0 ? "Chrome 131 · macOS" : "Safari · iPhone 15",
        success: i !== 4,
        createdAt: new Date(Date.now() - i * 26 * 60 * 60 * 1000),
      },
    });
  }

  await prisma.auditLog.createMany({
    data: [
      { actorId: null, actorEmail: "admin@raqami.pk", action: "KYC_APPROVED", entity: "KycRecord", entityId: "seed", ip: "103.255.4.10", metadata: JSON.stringify({ customer: "Ayesha Khan" }) },
      { actorEmail: "system@raqami.pk", action: "BANK_SYNC", entity: "BankIntegration", entityId: "HBL", ip: "127.0.0.1", metadata: JSON.stringify({ mode: "SIMULATED" }) },
      { actorEmail: "system@raqami.pk", action: "WEBHOOK_RECEIVED", entity: "WebhookEvent",         entityId: "evt_seed_1", ip: "127.0.0.1", metadata: JSON.stringify({ provider: "stripe-sandbox" }) },
      { actorEmail: "system@raqami.pk", action: "SUSPICIOUS_ACTIVITY_FLAGGED", entity: "Transaction", entityId: "seed", ip: "127.0.0.1", metadata: JSON.stringify({ reason: "Biller timeout", amount: 2000 }) },
    ],
  });

  await prisma.webhookEvent.create({
    data: {
      provider: "stripe-sandbox",
      eventType: "payment_intent.succeeded",
              externalId: "evt_seed_1",
        payload: JSON.stringify({ id: "evt_seed_1", amount: 500000, currency: "pkr", mode: "sandbox" }),
      status: "PROCESSED",
              signature: "sandbox-signature",
    },
  });

  // --- Savings rewards, merchants and agents -------------------------------
  await prisma.savingsGoal.create({
    data: {
      userId: demo.user.id,
      name: "Emergency fund",
      targetMinor: BigInt(500_000) * 100n,
      balanceMinor: 0n,
      targetDate: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000),
    },
  });

  for (const c of customers) {
    await prisma.rewardAccount.create({
      data: {
        userId: c.user.id,
        points: c === demo ? 1250 : 250,
        lifetimePoints: c === demo ? 3200 : 250,
        tier: c === demo ? "SILVER" : "BRONZE",
      },
    });
  }

  await prisma.campaign.create({
    data: {
      code: "WELCOME100",
      title: "Welcome cashback",
      description: "Claim PKR 100 cashback and 100 reward points on your first QR payment month.",
      kind: "CASHBACK",
      rewardPoints: 100,
      cashbackMinor: BigInt(100) * 100n,
      startsAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
      endsAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
      status: "ACTIVE",
      maxRedemptions: 5000,
      perUserLimit: 1,
    },
  });
  await prisma.campaign.create({
    data: {
      code: "BILLPOINTS",
      title: "Bill pay bonus",
      description: "Earn 50 points when you pay two utility bills this month.",
      kind: "POINTS",
      rewardPoints: 50,
      cashbackMinor: 0n,
      startsAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
      endsAt: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
      status: "ACTIVE",
      maxRedemptions: 5000,
      perUserLimit: 1,
    },
  });

  // Merchant demo account with a wallet and QR code.
  const merchantUser = await prisma.user.create({
    data: {
      email: "merchant@raqami.pk",
      passwordHash: hashPassword("Merchant@123"),
      fullName: "Sana Store",
      phone: "+92 300 8887776",
      role: "CUSTOMER",
      emailVerified: true,
      pinHash: hashPin("1234"),
      profile: { create: { city: "Karachi", occupation: "Merchant" } },
      wallet: {
        create: {
          accountNumber: "01109000001",
          iban: "PK36RAQM9000000001",
          balanceMinor: 0n,
          availableMinor: 0n,
        },
      },
    },
    include: { wallet: true },
  });
  await prisma.ledgerAccount.create({
    data: {
      code: "2000:01109000001",
      name: "Customer deposit 01109000001",
      type: "LIABILITY",
      walletId: merchantUser.wallet!.id,
    },
  });
  await prisma.merchant.create({
    data: {
      userId: merchantUser.id,
      businessName: "Sana Store",
      category: "RETAIL",
      city: "Karachi",
      address: "Shop 4, Tariq Road",
      phone: "+92 300 8887776",
      qrCode: "MER-SANASTORE01",
      status: "ACTIVE",
    },
  });

  // Agent demo account plus two directory agents.
  const agentDefs = [
    { name: "Imran Agent", email: "agent@raqami.pk", code: "AG-1001", business: "Imran Mobile & Cash", city: "Karachi", area: "Clifton", lat: 24.8138, lng: 67.0299, cash: 500_000 },
    { name: "Nadia Agent", email: "nadia.agent@raqami.pk", code: "AG-1002", business: "Nadia Easy Cash", city: "Lahore", area: "Gulberg", lat: 31.5204, lng: 74.3587, cash: 300_000 },
    { name: "Kashif Agent", email: "kashif.agent@raqami.pk", code: "AG-1003", business: "Kashif Mobile Point", city: "Islamabad", area: "F-10 Markaz", lat: 33.6844, lng: 73.0479, cash: 250_000 },
  ] as const;
  for (const def of agentDefs) {
    const agentUser = await prisma.user.create({
      data: {
        email: def.email,
        passwordHash: hashPassword("Agent@12345"),
        fullName: def.name,
        phone: "+92 300 7770000",
        role: "AGENT",
        emailVerified: true,
        pinHash: hashPin("1234"),
        profile: { create: { city: def.city, occupation: "Cash agent" } },
      },
    });
    await prisma.agent.create({
      data: {
        userId: agentUser.id,
        agentCode: def.code,
        businessName: def.business,
        city: def.city,
        area: def.area,
        address: `${def.area}, ${def.city}`,
        phone: "+92 300 7770000",
        status: "ACTIVE",
        cashBalanceMinor: BigInt(def.cash) * 100n,
        commissionBps: 60,
        lat: def.lat,
        lng: def.lng,
      },
    });
  }

  console.log("Seed complete.");
  console.log("Admin:    admin@raqami.pk / Admin@12345");
  console.log("Customer: ayesha@raqami.pk / Customer@123  (transaction PIN 1234)");
  console.log("Merchant: merchant@raqami.pk / Merchant@123");
  console.log("Agent:    agent@raqami.pk / Agent@12345");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
