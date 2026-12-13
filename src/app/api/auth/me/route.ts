import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { handle } from "@/lib/http";

export async function GET() {
  return handle(async () => {
    const sessionUser = await getCurrentUser();
    if (!sessionUser) return { user: null };

    const user = await prisma.user.findUnique({
      where: { id: sessionUser.id },
      include: { wallet: true, profile: true, kyc: true },
    });
    if (!user) return { user: null };

    return {
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        phone: user.phone,
        role: user.role,
        emailVerified: user.emailVerified,
        twoFactorEnabled: user.twoFactorEnabled,
        accountNumber: user.wallet?.accountNumber ?? null,
        iban: user.wallet?.iban ?? null,
        kycStatus: user.kyc?.status ?? "PENDING",
        profile: user.profile,
      },
    };
  });
}
