import { prisma } from "@/lib/prisma";
import { handle } from "@/lib/http";
import { BANKS } from "@/lib/banks";

export async function GET() {
  return handle(async () => {
    const integrations = await prisma.bankIntegration.findMany();
    const byCode = new Map(integrations.map((i) => [i.bankCode, i]));

    const banks = [
      {
        code: "RAQAMI",
        name: "RAQAMI Wallet",
        short: "RAQAMI",
        kind: "BANK" as const,
        mode: "INTERNAL" as const,
        color: "#00C878",
      },
      ...BANKS.map((b) => {
        const integration = byCode.get(b.code);
        return {
          code: b.code,
          name: b.name,
          short: b.short,
          kind: b.kind,
          mode: (integration?.mode ?? b.mode) as "SANDBOX" | "SIMULATED",
          color: b.color,
          status: integration?.status ?? "CONNECTED",
          latencyMs: integration?.latencyMs ?? 150,
        };
      }),
    ];

    return { banks, directorySize: BANKS.length };
  });
}
