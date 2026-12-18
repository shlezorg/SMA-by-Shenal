import type { PrismaClient } from "@/generated/prisma/client";
import { hasPermission, isActive, isAdmin, type Viewer } from "./permissions";

/**
 * Record-level access checks. Each function answers "may this viewer touch
 * this record?" using the database, so it stays correct when enrolments,
 * course assignments or parent links change.
 *
 * They take the Prisma client as an argument so they can be tested against a
 * real database and reused inside transactions.
 */

type Db = Pick<
  PrismaClient,
  "courseTeacher" | "enrolment" | "parentStudentLink" | "lesson" | "liveClass" | "attempt"
>;

/** An enrolment grants access while ACTIVE and inside its date window. */
export function activeEnrolmentWhere(studentId: string, now: Date) {
  return {
    studentId,
    status: "ACTIVE" as const,
    startsAt: { lte: now },
    OR: [{ endsAt: null }, { endsAt: { gt: now } }],
  };
}

/** Teachers manage only courses they are assigned to; admins manage all. */
export async function canManageCourse(db: Db, viewer: Viewer | null, courseId: string): Promise<boolean> {
  if (!hasPermission(viewer, "content.manage")) return false;
  if (isAdmin(viewer)) return true;
  if (!viewer!.roles.includes("TEACHER")) return false;
  const link = await db.courseTeacher.findUnique({
    where: { courseId_teacherId: { courseId, teacherId: viewer!.id } },
    select: { courseId: true },
  });
  return !!link;
}

/**
 * Who may read a student's records (progress, results, attendance):
 * the student, an admin, a parent with an ACTIVE link, or a teacher of a
 * course the student is actively enrolled in.
 */
export async function canReadStudent(
  db: Db,
  viewer: Viewer | null,
  studentId: string,
  now: Date = new Date(),
): Promise<boolean> {
  if (!hasPermission(viewer, "studentRecords.read")) return false;
  const v = viewer!;
  if (v.id === studentId && v.roles.includes("STUDENT")) return true;
  if (isAdmin(v)) return true;

  if (v.roles.includes("PARENT")) {
    const link = await db.parentStudentLink.findFirst({
      where: { parentId: v.id, studentId, status: "ACTIVE" },
      select: { id: true },
    });
    if (link) return true;
  }

  if (v.roles.includes("TEACHER")) {
    const shared = await db.enrolment.findFirst({
      where: {
        ...activeEnrolmentWhere(studentId, now),
        course: { teachers: { some: { teacherId: v.id } } },
      },
      select: { id: true },
    });
    if (shared) return true;
  }

  return false;
}

/**
 * Lesson access. Staff who manage the course can always open it. Students need
 * a published lesson in a published course plus an active enrolment, except
 * for lessons marked as free previews.
 */
export async function canViewLesson(
  db: Db,
  viewer: Viewer | null,
  lessonId: string,
  now: Date = new Date(),
): Promise<boolean> {
  const lesson = await db.lesson.findUnique({
    where: { id: lessonId },
    select: {
      status: true,
      isPreview: true,
      topic: { select: { subject: { select: { courseId: true, course: { select: { status: true } } } } } },
    },
  });
  if (!lesson) return false;
  const courseId = lesson.topic.subject.courseId;

  if (await canManageCourse(db, viewer, courseId)) return true;

  const published = lesson.status === "PUBLISHED" && lesson.topic.subject.course.status === "PUBLISHED";
  if (!published) return false;
  if (lesson.isPreview) return true;

  if (!isActive(viewer) || !hasPermission(viewer, "learn.access")) return false;
  const enrolment = await db.enrolment.findFirst({
    where: { ...activeEnrolmentWhere(viewer.id, now), courseId },
    select: { id: true },
  });
  return !!enrolment;
}

/**
 * A live-class join link is released only to course staff, or to an actively
 * enrolled student from `windowMinutes` before the start until the end.
 */
export async function canJoinLiveClass(
  db: Db,
  viewer: Viewer | null,
  liveClassId: string,
  now: Date = new Date(),
  windowMinutes = 15,
): Promise<boolean> {
  const live = await db.liveClass.findUnique({
    where: { id: liveClassId },
    select: { courseId: true, startsAt: true, endsAt: true, status: true },
  });
  if (!live || live.status === "CANCELLED" || live.status === "COMPLETED") return false;
  if (await canManageCourse(db, viewer, live.courseId)) return true;

  if (!isActive(viewer) || !hasPermission(viewer, "learn.access")) return false;
  const opens = new Date(live.startsAt.getTime() - windowMinutes * 60_000);
  if (now < opens || now > live.endsAt) return false;

  const enrolment = await db.enrolment.findFirst({
    where: { ...activeEnrolmentWhere(viewer.id, now), courseId: live.courseId },
    select: { id: true },
  });
  return !!enrolment;
}

/**
 * Correct answers and explanations for an attempt are released only after
 * submission, and then according to the assessment's release rule. Course
 * staff can always see them.
 */
export async function canSeeAttemptAnswers(
  db: Db,
  viewer: Viewer | null,
  attemptId: string,
  now: Date = new Date(),
): Promise<boolean> {
  const attempt = await db.attempt.findUnique({
    where: { id: attemptId },
    select: {
      studentId: true,
      status: true,
      assessment: { select: { courseId: true, answerRelease: true, closesAt: true } },
    },
  });
  if (!attempt) return false;
  if (attempt.assessment && (await canManageCourse(db, viewer, attempt.assessment.courseId))) return true;
  if (!(await canReadStudent(db, viewer, attempt.studentId, now))) return false;
  if (attempt.status === "IN_PROGRESS") return false;
  if (!attempt.assessment) return true; // practice: feedback is immediate

  switch (attempt.assessment.answerRelease) {
    case "AFTER_SUBMIT":
      return true;
    case "AFTER_CLOSE":
      return !!attempt.assessment.closesAt && now >= attempt.assessment.closesAt;
    case "NEVER":
      return false;
  }
}
