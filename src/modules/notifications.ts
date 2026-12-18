import type { PrismaClient } from "@/generated/prisma/client";
import { isActive, type Viewer, ForbiddenError } from "@/lib/auth/permissions";

type Db = Pick<PrismaClient, "notification">;

function requireActive(viewer: Viewer | null): asserts viewer is Viewer {
  if (!isActive(viewer)) throw new ForbiddenError();
}

/** A user only ever sees and changes their own notifications. */
export async function listNotifications(db: Db, viewer: Viewer | null, take = 50) {
  requireActive(viewer);
  return db.notification.findMany({
    where: { userId: viewer.id },
    orderBy: { createdAt: "desc" },
    take,
    select: { id: true, type: true, title: true, body: true, link: true, readAt: true, createdAt: true },
  });
}

export async function unreadCount(db: Db, viewer: Viewer | null) {
  requireActive(viewer);
  return db.notification.count({ where: { userId: viewer.id, readAt: null } });
}

export async function markNotificationsRead(db: Db, viewer: Viewer | null, ids: string[] | "all", now = new Date()) {
  requireActive(viewer);
  await db.notification.updateMany({
    where: { userId: viewer.id, readAt: null, ...(ids !== "all" && { id: { in: ids } }) },
    data: { readAt: now },
  });
}

/** Notification links are internal paths only. */
export function safeInternalLink(link: string | null): string | null {
  return link && link.startsWith("/") && !link.startsWith("//") ? link : null;
}
