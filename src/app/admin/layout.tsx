import { redirect } from "next/navigation";
import DashboardShell from "@/components/layout/dashboard-shell";
import { getCurrentUser } from "@/lib/auth";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getCurrentUser();
  if (!session) redirect("/login?next=/admin");
  if (session.role !== "ADMIN") redirect("/dashboard");

  return (
    <DashboardShell
      variant="admin"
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
