import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { audit, enforceRateLimit, handle, parseBody } from "@/lib/http";
import { setTransactionPin } from "@/lib/pin";

const schema = z.object({
  currentPin: z.string().regex(/^\d{4}$/).optional(),
  newPin: z
    .string()
    .regex(/^\d{4}$/, "The PIN must be 4 digits.")
    .refine((value) => !/^(\d)\1{3}$/.test(value), "Do not use four repeated digits.")
    .refine((value) => !["1234", "0000", "1111"].includes(value), "Choose a stronger PIN."),
});

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser();
    await enforceRateLimit("pin", 8);
    const body = await parseBody(request, schema);
    await setTransactionPin(user.id, body.newPin, body.currentPin);
    await prisma.notification.create({
      data: {
        userId: user.id,
        type: "SECURITY",
        title: "Transaction PIN changed",
        body: "Your transaction PIN was updated. If this was not you, contact support now.",
      },
    });
    await audit({
      actorId: user.id,
      actorEmail: user.email,
      action: "PIN_CHANGED",
      entity: "User",
      entityId: user.id,
    });
    return { status: "UPDATED" };
  });
}
