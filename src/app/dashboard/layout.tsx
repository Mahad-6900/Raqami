import { redirect } from "next/navigation";
import DashboardShell from "@/components/layout/dashboard-shell";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export default async function CustomerLayout({ children }: { children: React.ReactNode }) {
  const session = await getCurrentUser();
  if (!session) redirect("/login?next=/dashboard");

  // One query instead of two: the wallet and the avatar come from the same
  // user row, so every dashboard navigation saves a database round trip.
  const record = await prisma.user.findUnique({
    where: { id: session.id },
    select: {
      avatarUrl: true,
      wallet: {
        select: { availableMinor: true, accountNumber: true },
      },
    },
  });
  const wallet = record?.wallet ?? null;

  return (
    <DashboardShell
      user={{
        id: session.id,
        fullName: session.fullName,
        email: session.email,
        role: session.role,
        avatarUrl: record?.avatarUrl ?? null,
        balanceMinor: wallet?.availableMinor.toString(),
        accountNumber: wallet?.accountNumber,
      }}
    >
      {children}
    </DashboardShell>
  );
}
