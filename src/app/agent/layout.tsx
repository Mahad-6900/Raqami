import { redirect } from "next/navigation";
import DashboardShell from "@/components/layout/dashboard-shell";
import { getCurrentUser } from "@/lib/auth";

export default async function AgentLayout({ children }: { children: React.ReactNode }) {
  const session = await getCurrentUser();
  if (!session) redirect("/login?next=/agent");
  if (session.role !== "AGENT" && session.role !== "ADMIN") redirect("/dashboard");

  return (
    <DashboardShell
      variant="agent"
      user={{
        id: session.id,
        fullName: session.fullName,
        email: session.email,
        role: session.role,
      }}
    >
      {children}
    </DashboardShell>
  );
}
