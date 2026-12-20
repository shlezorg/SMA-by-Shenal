import { z } from "zod";
import { POLICY_VERSION } from "@/config/legal";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { ForbiddenError, hasPermission, requirePermission, type Viewer } from "@/lib/auth/permissions";
import { activeEnrolmentWhere, canReadStudent } from "@/lib/auth/scope";
import { sendAccountEmail } from "./account-emails";
import { firstErrors, phoneSchema, type SignUp } from "./registration";

/**
 * Parent and guardian accounts.
 *
 * A parent asks to be linked to a child by giving the child's student code
 * and name. The academy checks the request against the guardian details the
 * student registered with, and only an approved (ACTIVE) link lets the parent
 * see anything about the child. Parents see progress and course status, never
 * other students and never the child's password or sessions.
 */

type Db = PrismaClient;
type Tx = Prisma.TransactionClient;


const childFields = {
  studentCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^SMA-\d{2}-[A-Z0-9]{5}$/, "Enter the student code exactly as shown on your child's account, e.g. SMA-26-AB12C."),
  studentName: z.string().trim().min(2, "Enter your child's name as registered.").max(120),
  relationship: z.enum(["MOTHER", "FATHER", "GUARDIAN", "OTHER"], { message: "Choose how you are related to the student." }),
};

export const parentRegistrationSchema = z
  .object({
    name: z.string().trim().min(2, "Enter your full name.").max(120),
    email: z.string().trim().toLowerCase().email("Enter an email address like name@example.com."),
    phone: phoneSchema,
    password: z.string().min(8, "Use at least 8 characters.").max(128, "Use at most 128 characters."),
    confirmPassword: z.string(),
    ...childFields,
    acceptTerms: z.literal(true, { message: "You must accept the terms and privacy policy." }),
  })
  .refine((v) => v.password === v.confirmPassword, { path: ["confirmPassword"], message: "The passwords do not match." });

export const childLinkSchema = z.object(childFields);

export type ParentFieldErrors = Partial<Record<keyof z.infer<typeof parentRegistrationSchema> | "form", string>>;

const NO_MATCH = "We couldn't match that student code and name. Check the code on your child's account page and use the name they registered with.";

const norm = (s: string) => s.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();

/**
 * Finds the student for a code + name. The name must match the registered
 * name, or its first name, so a guessed code alone reveals nothing.
 */
async function findChild(db: Db | Tx, code: string, name: string) {
  const p = await db.studentProfile.findUnique({ where: { studentCode: code }, select: { userId: true, user: { select: { name: true, status: true } } } });
  if (!p || p.user.status === "DEACTIVATED") return null;
  const registered = norm(p.user.name);
  const typed = norm(name);
  const ok = typed === registered || typed === registered.split(" ")[0] || registered.startsWith(`${typed} `);
  return ok ? p.userId : null;
}

/** Registers a parent account (PENDING) with a link request to one child. */
export async function registerParent(db: Db, signUp: SignUp, raw: unknown, meta: { ipAddress?: string; userAgent?: string } = {}) {
  const parsed = parentRegistrationSchema.safeParse(raw);
  if (!parsed.success) return { ok: false as const, errors: firstErrors(parsed.error) as ParentFieldErrors };
  const input = parsed.data;

  const studentId = await findChild(db, input.studentCode, input.studentName);
  if (!studentId) return { ok: false as const, errors: { studentCode: NO_MATCH } as ParentFieldErrors };

  let userId: string;
  try {
    ({ userId } = await signUp({ name: input.name, email: input.email, password: input.password }));
  } catch {
    return {
      ok: false as const,
      errors: { email: "This email can't be used to register. If you already have an account, log in or reset your password." } as ParentFieldErrors,
    };
  }

  try {
    await db.$transaction(async (tx) => {
      await tx.user.update({ where: { id: userId }, data: { status: "PENDING" } });
      await tx.userRole.create({ data: { userId, role: "PARENT" } });
      await tx.parentProfile.create({ data: { userId, phone: input.phone, whatsapp: input.phone } });
      await tx.parentStudentLink.create({ data: { parentId: userId, studentId, relationship: input.relationship, status: "PENDING" } });
      const consent = { subjectId: userId, givenById: userId, version: POLICY_VERSION, ipAddress: meta.ipAddress, userAgent: meta.userAgent };
      await tx.consentRecord.createMany({ data: [{ ...consent, type: "TERMS" }, { ...consent, type: "PRIVACY" }] });
      await tx.auditLog.create({
        data: { actorId: userId, action: "user.register", entityType: "user", entityId: userId, after: { role: "PARENT", studentId }, ipAddress: meta.ipAddress, userAgent: meta.userAgent },
      });
    });
  } catch (err) {
    await db.user.delete({ where: { id: userId } }).catch(() => undefined);
    throw err;
  }
  await sendAccountEmail([input.email], "parent-registered", { name: input.name, childName: input.studentName });
  return { ok: true as const, userId };
}

function requireParent(viewer: Viewer | null): asserts viewer is Viewer {
  requirePermission(viewer, "studentRecords.read");
  if (!viewer.roles.includes("PARENT")) throw new ForbiddenError();
}

/** An active parent asks to be linked to another child. */
export async function requestChildLink(db: Db, viewer: Viewer | null, input: z.input<typeof childLinkSchema>) {
  requireParent(viewer);
  const d = childLinkSchema.parse(input);
  const studentId = await findChild(db, d.studentCode, d.studentName);
  if (!studentId) return { ok: false as const, error: NO_MATCH };
  const existing = await db.parentStudentLink.findUnique({ where: { parentId_studentId: { parentId: viewer.id, studentId } }, select: { id: true, status: true } });
  if (existing?.status === "ACTIVE") return { ok: false as const, error: "This child is already linked to your account." };
  if (existing?.status === "PENDING") return { ok: false as const, error: "You've already asked to link this child. The academy will review it." };
  await db.$transaction(async (tx) => {
    const link = existing
      ? await tx.parentStudentLink.update({ where: { id: existing.id }, data: { status: "PENDING", relationship: d.relationship, verifiedAt: null, verifiedById: null } })
      : await tx.parentStudentLink.create({ data: { parentId: viewer.id, studentId, relationship: d.relationship } });
    await tx.auditLog.create({ data: { actorId: viewer.id, action: "parentLink.request", entityType: "parentLink", entityId: link.id } });
  });
  return { ok: true as const };
}

// ---------------------------------------------------------------------------
// Academy review
// ---------------------------------------------------------------------------

const digits = (s: string | null | undefined) => (s ?? "").replace(/\D/g, "").replace(/^94/, "0");

export async function listPendingParentLinks(db: Db, viewer: Viewer | null) {
  requirePermission(viewer, "parentLinks.manage");
  const links = await db.parentStudentLink.findMany({
    where: { status: "PENDING" },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      relationship: true,
      createdAt: true,
      parent: { select: { id: true, name: true, email: true, status: true, parentProfile: { select: { phone: true } } } },
      student: {
        select: {
          id: true,
          name: true,
          status: true,
          studentProfile: { select: { studentCode: true, guardianName: true, guardianPhone: true, guardianEmail: true, grade: { select: { name: true } } } },
        },
      },
    },
  });
  return links.map((l) => {
    const sp = l.student.studentProfile;
    return {
      ...l,
      // null: the student gave no guardian detail to compare with.
      matches: {
        email: sp?.guardianEmail ? sp.guardianEmail.toLowerCase() === l.parent.email.toLowerCase() : null,
        phone: sp?.guardianPhone ? digits(sp.guardianPhone) === digits(l.parent.parentProfile?.phone) : null,
        name: sp?.guardianName ? norm(sp.guardianName) === norm(l.parent.name) : null,
      },
    };
  });
}

export async function decideParentLink(db: Db, viewer: Viewer | null, linkId: string, decision: "approve" | "reject") {
  requirePermission(viewer, "parentLinks.manage");
  const approve = decision === "approve";
  const result = await db.$transaction(async (tx) => {
    const l = await tx.parentStudentLink.findUnique({
      where: { id: linkId },
      select: {
        status: true,
        parentId: true,
        studentId: true,
        parent: { select: { status: true, name: true, email: true } },
        student: { select: { name: true } },
      },
    });
    if (!l) throw new ForbiddenError("Link request not found.");
    if (l.parentId === viewer.id || l.studentId === viewer.id) throw new ForbiddenError("You can't decide on a link to your own account.");
    if (l.status !== "PENDING") return { changed: false, l };
    await tx.parentStudentLink.update({
      where: { id: linkId },
      data: { status: approve ? "ACTIVE" : "REVOKED", verifiedById: viewer.id, verifiedAt: new Date() },
    });
    if (approve && l.parent.status === "PENDING") await tx.user.update({ where: { id: l.parentId }, data: { status: "ACTIVE" } });
    if (!approve && l.parent.status === "PENDING") {
      const others = await tx.parentStudentLink.count({ where: { parentId: l.parentId, status: { in: ["PENDING", "ACTIVE"] } } });
      if (others === 0) {
        await tx.user.update({ where: { id: l.parentId }, data: { status: "DEACTIVATED" } });
        await tx.session.deleteMany({ where: { userId: l.parentId } });
      }
    }
    await tx.notification.create({
      data: {
        userId: l.parentId,
        type: "ACCOUNT",
        title: approve ? `You're now linked to ${l.student.name}` : `Your request to link to ${l.student.name} was not approved`,
        body: approve ? "You can follow their courses and progress from your dashboard." : "Please contact the academy if you think this is a mistake.",
        link: approve ? `/parent/children/${l.studentId}` : "/contact",
      },
    });
    await tx.auditLog.create({
      data: { actorId: viewer.id, action: approve ? "parentLink.approve" : "parentLink.reject", entityType: "parentLink", entityId: linkId, before: { status: "PENDING" }, after: { status: approve ? "ACTIVE" : "REVOKED" } },
    });
    return { changed: true, l };
  });
  if (result.changed) {
    const { parent, student } = result.l;
    await sendAccountEmail([parent.email], approve ? "link-approved" : "link-rejected", { name: parent.name, childName: student.name });
  }
  return { changed: result.changed };
}

/** Ends an approved link; the parent immediately loses access to the child's records. */
export async function revokeParentLink(db: Db, viewer: Viewer | null, linkId: string) {
  requirePermission(viewer, "parentLinks.manage");
  await db.$transaction(async (tx) => {
    const l = await tx.parentStudentLink.findUnique({ where: { id: linkId }, select: { status: true, parentId: true, student: { select: { name: true } } } });
    if (!l || l.status === "REVOKED") return;
    await tx.parentStudentLink.update({ where: { id: linkId }, data: { status: "REVOKED" } });
    await tx.notification.create({
      data: { userId: l.parentId, type: "ACCOUNT", title: `Your link to ${l.student.name} has ended`, body: "Please contact the academy if you have questions.", link: "/contact" },
    });
    await tx.auditLog.create({ data: { actorId: viewer.id, action: "parentLink.revoke", entityType: "parentLink", entityId: linkId, before: { status: l.status }, after: { status: "REVOKED" } } });
  });
}

/** Links of one account (as parent or as student), for the admin user page. */
export async function listLinksForUser(db: Db, viewer: Viewer | null, userId: string) {
  if (!hasPermission(viewer, "parentLinks.manage")) return [];
  return db.parentStudentLink.findMany({
    where: { OR: [{ parentId: userId }, { studentId: userId }] },
    orderBy: { createdAt: "desc" },
    select: { id: true, status: true, relationship: true, parent: { select: { id: true, name: true } }, student: { select: { id: true, name: true } } },
  });
}

// ---------------------------------------------------------------------------
// The parent's view
// ---------------------------------------------------------------------------

export async function listMyChildren(db: Db, viewer: Viewer | null, now = new Date()) {
  requireParent(viewer);
  const links = await db.parentStudentLink.findMany({
    where: { parentId: viewer.id, status: { in: ["ACTIVE", "PENDING"] } },
    orderBy: { createdAt: "asc" },
    select: { id: true, status: true, relationship: true, student: { select: { id: true, name: true } } },
  });
  const active = links.filter((l) => l.status === "ACTIVE");
  const ids = active.map((l) => l.student.id);
  const [profiles, enrolments, recent] = await Promise.all([
    db.studentProfile.findMany({ where: { userId: { in: ids } }, select: { userId: true, studentCode: true, grade: { select: { name: true } } } }),
    db.enrolment.findMany({ where: { studentId: { in: ids }, status: "ACTIVE", startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gt: now } }] }, select: { studentId: true } }),
    db.lessonProgress.groupBy({ by: ["studentId"], where: { studentId: { in: ids } }, _max: { lastViewedAt: true } }),
  ]);
  return {
    pending: links.filter((l) => l.status === "PENDING").map((l) => ({ id: l.id, name: l.student.name })),
    children: active.map((l) => ({
      id: l.student.id,
      name: l.student.name,
      relationship: l.relationship,
      studentCode: profiles.find((p) => p.userId === l.student.id)?.studentCode ?? null,
      grade: profiles.find((p) => p.userId === l.student.id)?.grade?.name ?? null,
      activeCourses: enrolments.filter((e) => e.studentId === l.student.id).length,
      lastActive: recent.find((r) => r.studentId === l.student.id)?._max.lastViewedAt ?? null,
    })),
  };
}

/**
 * One child's courses, progress and recent study, for a linked parent (or
 * anyone else `canReadStudent` allows). Returns null when not allowed, so a
 * missing link and a missing student look the same.
 */
export async function getChildOverview(db: Db, viewer: Viewer | null, studentId: string, now = new Date()) {
  if (!(await canReadStudent(db, viewer, studentId, now))) return null;
  const student = await db.user.findUnique({
    where: { id: studentId },
    select: { id: true, name: true, status: true, roles: { select: { role: true } }, studentProfile: { select: { studentCode: true, medium: true, grade: { select: { name: true } } } } },
  });
  if (!student || !student.roles.some((r) => r.role === "STUDENT")) return null;

  const enrolments = await db.enrolment.findMany({
    where: { studentId },
    orderBy: { createdAt: "desc" },
    select: { id: true, status: true, startsAt: true, endsAt: true, course: { select: { id: true, title: true, status: true } } },
  });
  const activeIds = (await db.enrolment.findMany({ where: activeEnrolmentWhere(studentId, now), select: { courseId: true } })).map((e) => e.courseId);
  const lessons = await db.lesson.findMany({
    where: { status: "PUBLISHED", topic: { subject: { courseId: { in: enrolments.map((e) => e.course.id) } } } },
    select: { id: true, topic: { select: { subject: { select: { courseId: true } } } } },
  });
  const progress = await db.lessonProgress.findMany({
    where: { studentId, lessonId: { in: lessons.map((l) => l.id) } },
    select: { lessonId: true, status: true, lastViewedAt: true },
  });
  const since = new Date(now.getTime() - 14 * 86400000);
  const recent = await db.lessonProgress.findMany({
    where: { studentId, lastViewedAt: { gte: since } },
    orderBy: { lastViewedAt: "desc" },
    take: 15,
    select: { status: true, lastViewedAt: true, completedAt: true, lesson: { select: { title: true, topic: { select: { subject: { select: { course: { select: { title: true } } } } } } } } },
  });

  const courses = enrolments
    .filter((e) => e.status !== "CANCELLED")
    .map((e) => {
      const ids = new Set(lessons.filter((l) => l.topic.subject.courseId === e.course.id).map((l) => l.id));
      const mine = progress.filter((p) => ids.has(p.lessonId));
      const completed = mine.filter((p) => p.status === "COMPLETED").length;
      const last = mine.reduce<Date | null>((m, p) => (!m || p.lastViewedAt > m ? p.lastViewedAt : m), null);
      return {
        id: e.id,
        title: e.course.title,
        status: e.status,
        hasAccess: activeIds.includes(e.course.id),
        endsAt: e.endsAt,
        totalLessons: ids.size,
        completed,
        lastActive: last,
      };
    });

  return {
    id: student.id,
    name: student.name,
    accountStatus: student.status,
    studentCode: student.studentProfile?.studentCode ?? null,
    grade: student.studentProfile?.grade?.name ?? null,
    courses,
    recent: recent.map((r) => ({
      lesson: r.lesson.title,
      course: r.lesson.topic.subject.course.title,
      completed: r.status === "COMPLETED",
      at: r.status === "COMPLETED" && r.completedAt ? r.completedAt : r.lastViewedAt,
    })),
    completedLast14Days: await db.lessonProgress.count({ where: { studentId, status: "COMPLETED", completedAt: { gte: since } } }),
  };
}
