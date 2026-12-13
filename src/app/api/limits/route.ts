import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/http";
import { remainingLimits } from "@/lib/limits";

export async function GET() {
  return handle(async () => {
    const user = await requireUser();
    const channels = await remainingLimits(user.id);
    return { channels };
  });
}
