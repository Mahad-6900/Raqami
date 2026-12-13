import { destroySession, getCurrentUser } from "@/lib/auth";
import { audit, handle } from "@/lib/http";

export async function POST() {
  return handle(async () => {
    const user = await getCurrentUser();
    await destroySession();
    if (user) {
      await audit({
        actorId: user.id,
        actorEmail: user.email,
        action: "LOGOUT",
        entity: "User",
        entityId: user.id,
      });
    }
    return { signedOut: true };
  });
}
