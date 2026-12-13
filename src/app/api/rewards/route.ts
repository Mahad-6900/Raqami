import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { audit, enforceRateLimit, handle, parseBody } from "@/lib/http";
import { redeemCampaign, redeemPoints, rewardSummary } from "@/lib/services";

export async function GET() {
  return handle(async () => {
    const user = await requireUser();
    return rewardSummary(user.id);
  });
}

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("campaign"),
    campaignId: z.string().min(1),
    pin: z.string().regex(/^\d{4}$/, "Enter your 4 digit transaction PIN."),
  }),
  z.object({
    action: z.literal("points"),
    points: z.number().int().min(100),
    pin: z.string().regex(/^\d{4}$/, "Enter your 4 digit transaction PIN."),
  }),
]);

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser();
    await enforceRateLimit("rewards", 15);
    const body = await parseBody(request, schema);
    const result =
      body.action === "campaign"
        ? await redeemCampaign(user.id, body.campaignId, body.pin)
        : await redeemPoints(user.id, body.points, body.pin);

    await audit({
      actorId: user.id,
      actorEmail: user.email,
      action: "REWARD_REDEEMED",
      entity: "RewardAccount",
      entityId: user.id,
      metadata: { action: body.action, result },
    });
    return result;
  });
}
