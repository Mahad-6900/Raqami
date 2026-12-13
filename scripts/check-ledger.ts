import { PrismaClient } from "@prisma/client";

const p = new PrismaClient();

async function main() {
  const ws = await p.wallet.findMany({
    include: { user: true, ledgerAccount: { include: { lines: true } } },
  });
  for (const w of ws) {
    const liab = (w.ledgerAccount?.lines ?? []).reduce((s, l) => s + l.creditMinor - l.debitMinor, 0n);
    if (liab !== w.balanceMinor) {
      console.log(w.user.email, "wallet", w.balanceMinor.toString(), "ledger", liab.toString(), "diff", (liab - w.balanceMinor).toString());
    }
  }
  const lines = await p.journalLine.findMany();
  const d = lines.reduce((s, l) => s + l.debitMinor, 0n);
  const c = lines.reduce((s, l) => s + l.creditMinor, 0n);
  console.log("trial", d.toString(), c.toString(), d === c);
  const orphan = await p.transaction.count({ where: { status: "COMPLETED", journalEntry: { is: null } } });
  console.log("orphan completed tx", orphan);
  await p.$disconnect();
}

main();
