
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { handle, parseBody } from "@/lib/http";

const notificationFields = {
  id: true,
  type: true,
  title: true,
  body: true,
  read: true,
  createdAt: true,
} as const;

export async function GET() {
  return handle(async () => {
    const user = await requireUser();

    const [items, unread] = await Promise.all([
      prisma.notification.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: "desc" },
        take: 30,
        select: notificationFields,
      }),
      prisma.notification.count({
        where: { userId: user.id, read: false },
      }),
    ]);

    return {
      unread,
      notifications: items.map((n) => ({
        id: n.id,
        type: n.type,
        title: n.title,
        body: n.body,
        read: n.read,
        createdAt: n.createdAt.toISOString(),
      })),
    };
  });
}

const schema = z.object({
  ids: z.array(z.string()).optional(),
  markAll: z.boolean().optional(),
});

export async function PATCH(request: Request) {
  return handle(async () => {
    const user = await requireUser();
    const body = await parseBody(request, schema);

    if (body.markAll) {
      await prisma.notification.updateMany({
        where: { userId: user.id, read: false },
        data: { read: true },
      });
    } else if (body.ids?.length) {
      await prisma.notification.updateMany({
        where: { userId: user.id, id: { in: body.ids } },
        data: { read: true },
      });
    }

    const unread = await prisma.notification.count({
      where: { userId: user.id, read: false },
    });

    return { updated: true, unread };
  });
}
