import { prisma } from "@/lib/prisma";
import { handle } from "@/lib/http";

export async function GET() {
  return handle(async () => {
    const rates = await prisma.exchangeRate.findMany({ orderBy: { base: "asc" } });
    return {
      base: "PKR",
      rates: rates.map((r) => ({
        pair: `${r.base}/${r.quote}`,
        base: r.base,
        quote: r.quote,
        rate: r.rate,
        updatedAt: r.updatedAt.toISOString(),
      })),
      source: "indicative rates",
      demoData: false,
    };
  });
}
