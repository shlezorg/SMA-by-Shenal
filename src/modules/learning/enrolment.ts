import type { PrismaClient } from "@/generated/prisma/client";
import { ForbiddenError, requirePermission, type Viewer } from "@/lib/auth/permissions";
import { activeEnrolmentWhere } from "@/lib/auth/scope";

type Db = PrismaClient;

export class EnrolmentError extends Error {
  readonly status = 400;
}

const publishedCourse = { status: "PUBLISHED" as const, grade: { isActive: true } };

/** Published-lesson counts and the student's completed counts, per course. */
async function progressByCourse(db: Db, studentId: string, courseIds: string[]) {
  if (courseIds.length === 0) return new Map<string, { total: number; done: number }>();
  const lessons = await db.lesson.findMany({
    where: { status: "PUBLISHED", topic: { subject: { courseId: { in: courseIds } } } },
    select: {
      topic: { select: { subject: { select: { courseId: true } } } },
      progress: { where: { studentId, status: "COMPLETED" }, select: { lessonId: true } },
    },
  });
  const map = new Map<string, { total: number; done: number }>();
  for (const id of courseIds) map.set(id, { total: 0, done: 0 });
  for (const l of lessons) {
    const m = map.get(l.topic.subject.courseId)!;
    m.total += 1;
    if (l.progress.length > 0) m.done += 1;
  }
  return map;
}

export function percent(done: number, total: number) {
  return total === 0 ? 0 : Math.round((done / total) * 100);
}

/** The student's courses: active ones with progress, plus pending requests. */
export async function listMyCourses(db: Db, viewer: Viewer | null, now = new Date()) {
  requirePermission(viewer, "learn.access");
  const enrolments = await db.enrolment.findMany({
    where: { studentId: viewer.id, status: { in: ["ACTIVE", "PENDING"] }, course: publishedCourse },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      status: true,
      startsAt: true,
      endsAt: true,
      course: {
        select: { id: true, slug: true, title: true, summary: true, medium: true, grade: { select: { name: true } } },
      },
    },
  });
  const isUsable = (e: (typeof enrolments)[number]) =>
    e.status === "ACTIVE" && e.startsAt <= now && (!e.endsAt || e.endsAt > now);
  const active = enrolments.filter(isUsable);
  const progress = await progressByCourse(db, viewer.id, active.map((e) => e.course.id));
  return {
    active: active.map((e) => {
      const p = progress.get(e.course.id)!;
      return { ...e, totalLessons: p.total, completedLessons: p.done, percent: percent(p.done, p.total) };
    }),
    pending: enrolments.filter((e) => e.status === "PENDING"),
  };
}

/**
 * Published courses the student is not yet in. Defaults to the student's own
 * grade and medium; `allGrades` widens it.
 */
export async function listJoinableCourses(db: Db, viewer: Viewer | null, opts: { allGrades?: boolean } = {}) {
  requirePermission(viewer, "learn.access");
  const profile = await db.studentProfile.findUnique({
    where: { userId: viewer.id },
    select: { gradeId: true, medium: true },
  });
  const own = !opts.allGrades && profile?.gradeId ? { gradeId: profile.gradeId, ...(profile.medium && { medium: profile.medium }) } : {};
  return db.course.findMany({
    where: {
      ...publishedCourse,
      ...own,
      enrolments: { none: { studentId: viewer.id, status: { in: ["ACTIVE", "PENDING"] } } },
    },
    orderBy: [{ grade: { level: "asc" } }, { sortOrder: "asc" }, { title: "asc" }],
    select: {
      id: true,
      slug: true,
      title: true,
      summary: true,
      medium: true,
      isFree: true,
      grade: { select: { name: true } },
    },
  });
}

/**
 * Joins a course. Free courses open at once. Paid courses create a request
 * that an admin approves. This is also the fallback when online payment (PayHere) is not set up.
 */
export async function requestEnrolment(db: Db, viewer: Viewer | null, courseId: string) {
  requirePermission(viewer, "learn.access");
  const course = await db.course.findFirst({
    where: { id: courseId, ...publishedCourse },
    select: { id: true, isFree: true, title: true },
  });
  if (!course) throw new EnrolmentError("This course is not open for enrolment.");

  return db.$transaction(async (tx) => {
    const existing = await tx.enrolment.findUnique({
      where: { studentId_courseId: { studentId: viewer.id, courseId } },
      select: { id: true, status: true },
    });
    if (existing?.status === "ACTIVE" || existing?.status === "PENDING") {
      return { status: existing.status, created: false as const };
    }
    if (existing?.status === "SUSPENDED") throw new EnrolmentError("Your access to this course is paused. Please contact the academy.");

    const status = course.isFree ? ("ACTIVE" as const) : ("PENDING" as const);
    const data = {
      status,
      source: course.isFree ? ("FREE_COURSE" as const) : ("MANUAL" as const),
      startsAt: new Date(),
      endsAt: null,
      approvedById: null,
    };
    const enrolment = existing
      ? await tx.enrolment.update({ where: { id: existing.id }, data })
      : await tx.enrolment.create({ data: { ...data, studentId: viewer.id, courseId } });
    await tx.auditLog.create({
      data: {
        actorId: viewer.id,
        action: course.isFree ? "enrolment.join_free" : "enrolment.request",
        entityType: "enrolment",
        entityId: enrolment.id,
        after: { status, courseId },
      },
    });
    return { status, created: true as const };
  });
}

/** Paid-course requests waiting for an admin, oldest first. */
export async function listPendingEnrolments(db: Db, viewer: Viewer | null) {
  requirePermission(viewer, "enrolments.manage");
  return db.enrolment.findMany({
    where: { status: "PENDING" },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      createdAt: true,
      course: { select: { title: true, grade: { select: { name: true } }, medium: true } },
      student: {
        select: {
          id: true,
          name: true,
          email: true,
          studentProfile: { select: { studentCode: true, guardianName: true, guardianPhone: true, grade: { select: { name: true } } } },
        },
      },
    },
  });
}

export async function decideEnrolment(db: Db, viewer: Viewer | null, enrolmentId: string, decision: "approve" | "reject") {
  requirePermission(viewer, "enrolments.manage");
  return db.$transaction(async (tx) => {
    const e = await tx.enrolment.findUnique({
      where: { id: enrolmentId },
      select: { status: true, studentId: true, course: { select: { title: true, slug: true } } },
    });
    if (!e) throw new EnrolmentError("Enrolment not found.");
    if (e.studentId === viewer.id) throw new ForbiddenError("You cannot decide on your own enrolment.");
    if (e.status !== "PENDING") return { changed: false as const };
    const status = decision === "approve" ? ("ACTIVE" as const) : ("CANCELLED" as const);
    await tx.enrolment.update({
      where: { id: enrolmentId },
      data: { status, approvedById: decision === "approve" ? viewer.id : null, startsAt: new Date() },
    });
    await tx.notification.create({
      data: {
        userId: e.studentId,
        type: "ACCOUNT",
        title: decision === "approve" ? `You can now start ${e.course.title}` : `Your request for ${e.course.title} was not approved`,
        body: decision === "approve" ? "Open the course to see your lessons." : "Please contact the academy if you have questions.",
        link: decision === "approve" ? `/student/courses/${e.course.slug}` : "/contact",
      },
    });
    await tx.auditLog.create({
      data: {
        actorId: viewer.id,
        action: decision === "approve" ? "enrolment.approve" : "enrolment.reject",
        entityType: "enrolment",
        entityId: enrolmentId,
        before: { status: "PENDING" },
        after: { status },
      },
    });
    return { changed: true as const, status };
  });
}

/** True when the student has an enrolment that currently grants access. */
export async function hasActiveEnrolment(db: Db, studentId: string, courseId: string, now = new Date()) {
  return !!(await db.enrolment.findFirst({ where: { ...activeEnrolmentWhere(studentId, now), courseId }, select: { id: true } }));
}
