import { rotateSession } from "@/lib/auth";
import { handle } from "@/lib/http";

export async function POST() {
  return handle(async () => {
    const rotated = await rotateSession();
    return { rotated };
  });
}
