import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { toRupees } from "@/lib/utils";

function csvCell(value: string | number) {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export async function GET(request: Request) {
  const user = await requireUser();
  const url = new URL(request.url);
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");

  const rows = await prisma.transaction.findMany({
    where: {
      userId: user.id,
      ...(from || to
        ? {
            createdAt: {
              ...(from ? { gte: new Date(from) } : {}),
              ...(to ? { lte: new Date(`${to}T23:59:59.999Z`) } : {}),
            },
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 5000,
  });

  const header = [
    "Reference",
    "Date",
    "Type",
    "Direction",
    "Status",
    "Amount (PKR)",
    "Fee (PKR)",
    "Channel",
    "Counterparty",
    "Account",
    "Bank",
    "Description",
  ];

  const lines = [header.join(",")];
  for (const t of rows) {
    lines.push(
      [
        t.reference,
        t.createdAt.toISOString(),
        t.type,
        t.direction,
        t.status,
        toRupees(t.amountMinor).toFixed(2),
        toRupees(t.feeMinor).toFixed(2),
        t.channel,
        t.counterpartyName ?? "",
        t.counterpartyAccount ?? "",
        t.counterpartyBank ?? "",
        t.description,
      ]
        .map(csvCell)
        .join(",")
    );
  }

  return new Response(lines.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="raqami-statement-${new Date()
        .toISOString()
        .slice(0, 10)}.csv"`,
    },
  });
}
