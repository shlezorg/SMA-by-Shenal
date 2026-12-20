import type { PrismaClient } from "@/generated/prisma/client";
import { sendAccountEmail } from "./account-emails";
import { ForbiddenError, requirePermission, type Viewer } from "@/lib/auth/permissions";

type Db = Pick<PrismaClient, "$transaction" | "user">;

export class NotFoundError extends Error {
  readonly status = 404;
}

/** Student registrations waiting for an admin decision, oldest first. */
export async function listPendingRegistrations(db: Pick<PrismaClient, "user">, viewer: Viewer | null) {
  requirePermission(viewer, "users.manage");
  return db.user.findMany({
    where: { status: "PENDING", roles: { some: { role: "STUDENT" } } },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      email: true,
      createdAt: true,
      studentProfile: {
        select: {
          studentCode: true,
          medium: true,
          school: true,
          guardianName: true,
          guardianPhone: true,
          guardianEmail: true,
          grade: { select: { name: true } },
        },
      },
    },
  });
}

async function decide(db: Db, viewer: Viewer | null, userId: string, decision: "approve" | "reject") {
  requirePermission(viewer, "users.manage");
  if (viewer.id === userId) throw new ForbiddenError("You cannot decide on your own account.");

  const result = await db.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { status: true, name: true, email: true, studentProfile: { select: { guardianEmail: true } } },
    });
    if (!user) throw new NotFoundError("Registration not found.");
    if (user.status !== "PENDING") return { changed: false as const, status: user.status, user };

    const status = decision === "approve" ? "ACTIVE" : "DEACTIVATED";
    await tx.user.update({ where: { id: userId }, data: { status } });
    if (decision === "reject") await tx.session.deleteMany({ where: { userId } });
    await tx.notification.create({
      data: {
        userId,
        type: "ACCOUNT",
        title: decision === "approve" ? "Your account is approved" : "Your registration was not approved",
        body:
          decision === "approve"
            ? "You can now choose a course and start learning."
            : "Please contact the academy if you think this is a mistake.",
      },
    });
    await tx.auditLog.create({
      data: {
        actorId: viewer.id,
        action: decision === "approve" ? "user.approve" : "user.reject",
        entityType: "user",
        entityId: userId,
        before: { status: "PENDING" },
        after: { status },
      },
    });
    return { changed: true as const, status, user };
  });

  const { user, ...outcome } = result;
  if (outcome.changed) {
    await sendAccountEmail([user.email, user.studentProfile?.guardianEmail], decision === "approve" ? "student-approved" : "student-rejected", {
      name: user.name,
    });
  }
  return outcome;
}

export const approveRegistration = (db: Db, viewer: Viewer | null, userId: string) => decide(db, viewer, userId, "approve");
export const rejectRegistration = (db: Db, viewer: Viewer | null, userId: string) => decide(db, viewer, userId, "reject");
