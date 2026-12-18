import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  canJoinLiveClass,
  canManageCourse,
  canReadStudent,
  canSeeAttemptAnswers,
  canViewLesson,
} from "@/lib/auth/scope";
import { makeCourseWithLesson, makeUser, resetDb, testDb } from "./helpers";

const db = testDb();
beforeEach(() => resetDb(db));
afterAll(() => db.$disconnect());

const DAY = 86_400_000;

async function enrol(studentId: string, courseId: string, opts: { status?: "ACTIVE" | "EXPIRED"; endsAt?: Date } = {}) {
  return db.enrolment.create({
    data: { studentId, courseId, status: opts.status ?? "ACTIVE", source: "MANUAL", endsAt: opts.endsAt },
  });
}

describe("canManageCourse", () => {
  it("allows assigned teachers and admins only", async () => {
    const { course } = await makeCourseWithLesson(db);
    const assigned = await makeUser(db, ["TEACHER"]);
    const other = await makeUser(db, ["TEACHER"]);
    const admin = await makeUser(db, ["ACADEMY_ADMIN"]);
    const student = await makeUser(db, ["STUDENT"]);
    await db.courseTeacher.create({ data: { courseId: course.id, teacherId: assigned.id } });

    expect(await canManageCourse(db, assigned, course.id)).toBe(true);
    expect(await canManageCourse(db, other, course.id)).toBe(false);
    expect(await canManageCourse(db, admin, course.id)).toBe(true);
    expect(await canManageCourse(db, student, course.id)).toBe(false);
  });

  it("denies a suspended teacher even when assigned", async () => {
    const { course } = await makeCourseWithLesson(db);
    const t = await makeUser(db, ["TEACHER"], "SUSPENDED");
    await db.courseTeacher.create({ data: { courseId: course.id, teacherId: t.id } });
    expect(await canManageCourse(db, t, course.id)).toBe(false);
  });
});

describe("canReadStudent", () => {
  it("lets a student read only their own records", async () => {
    const a = await makeUser(db, ["STUDENT"]);
    const b = await makeUser(db, ["STUDENT"]);
    expect(await canReadStudent(db, a, a.id)).toBe(true);
    expect(await canReadStudent(db, a, b.id)).toBe(false);
  });

  it("lets a parent read only ACTIVE linked children", async () => {
    const parent = await makeUser(db, ["PARENT"]);
    const child = await makeUser(db, ["STUDENT"]);
    const stranger = await makeUser(db, ["STUDENT"]);
    const link = await db.parentStudentLink.create({
      data: { parentId: parent.id, studentId: child.id, status: "PENDING" },
    });
    expect(await canReadStudent(db, parent, child.id)).toBe(false);

    await db.parentStudentLink.update({ where: { id: link.id }, data: { status: "ACTIVE" } });
    expect(await canReadStudent(db, parent, child.id)).toBe(true);
    expect(await canReadStudent(db, parent, stranger.id)).toBe(false);

    await db.parentStudentLink.update({ where: { id: link.id }, data: { status: "REVOKED" } });
    expect(await canReadStudent(db, parent, child.id)).toBe(false);
  });

  it("lets a teacher read students actively enrolled in their courses only", async () => {
    const { course } = await makeCourseWithLesson(db);
    const { course: otherCourse } = await makeCourseWithLesson(db);
    const teacher = await makeUser(db, ["TEACHER"]);
    await db.courseTeacher.create({ data: { courseId: course.id, teacherId: teacher.id } });
    const mine = await makeUser(db, ["STUDENT"]);
    const notMine = await makeUser(db, ["STUDENT"]);
    const lapsed = await makeUser(db, ["STUDENT"]);
    await enrol(mine.id, course.id);
    await enrol(notMine.id, otherCourse.id);
    await enrol(lapsed.id, course.id, { endsAt: new Date(Date.now() - DAY) });

    expect(await canReadStudent(db, teacher, mine.id)).toBe(true);
    expect(await canReadStudent(db, teacher, notMine.id)).toBe(false);
    expect(await canReadStudent(db, teacher, lapsed.id)).toBe(false);
  });
});

describe("canViewLesson", () => {
  it("requires an active, unexpired enrolment for students", async () => {
    const { course, lesson } = await makeCourseWithLesson(db);
    const s = await makeUser(db, ["STUDENT"]);
    expect(await canViewLesson(db, s, lesson.id)).toBe(false);

    const e = await enrol(s.id, course.id, { endsAt: new Date(Date.now() + DAY) });
    expect(await canViewLesson(db, s, lesson.id)).toBe(true);
    expect(await canViewLesson(db, s, lesson.id, new Date(Date.now() + 2 * DAY))).toBe(false);

    await db.enrolment.update({ where: { id: e.id }, data: { status: "SUSPENDED" } });
    expect(await canViewLesson(db, s, lesson.id)).toBe(false);
  });

  it("hides draft lessons and draft courses from enrolled students", async () => {
    const draftLesson = await makeCourseWithLesson(db, { lessonPublished: false });
    const draftCourse = await makeCourseWithLesson(db, { coursePublished: false });
    const s = await makeUser(db, ["STUDENT"]);
    await enrol(s.id, draftLesson.course.id);
    await enrol(s.id, draftCourse.course.id);
    expect(await canViewLesson(db, s, draftLesson.lesson.id)).toBe(false);
    expect(await canViewLesson(db, s, draftCourse.lesson.id)).toBe(false);
  });

  it("shows free preview lessons to anyone", async () => {
    const { lesson } = await makeCourseWithLesson(db, { isPreview: true });
    expect(await canViewLesson(db, null, lesson.id)).toBe(true);
  });

  it("lets the assigned teacher open draft lessons", async () => {
    const { course, lesson } = await makeCourseWithLesson(db, { lessonPublished: false });
    const t = await makeUser(db, ["TEACHER"]);
    await db.courseTeacher.create({ data: { courseId: course.id, teacherId: t.id } });
    expect(await canViewLesson(db, t, lesson.id)).toBe(true);
  });

  it("does not let a parent stream lessons", async () => {
    const { lesson } = await makeCourseWithLesson(db);
    const p = await makeUser(db, ["PARENT"]);
    expect(await canViewLesson(db, p, lesson.id)).toBe(false);
  });
});

describe("canJoinLiveClass", () => {
  it("releases the join link to enrolled students only inside the time window", async () => {
    const { course } = await makeCourseWithLesson(db);
    const s = await makeUser(db, ["STUDENT"]);
    const outsider = await makeUser(db, ["STUDENT"]);
    await enrol(s.id, course.id);
    const start = new Date(Date.now() + 60 * 60_000);
    const live = await db.liveClass.create({
      data: { courseId: course.id, title: "Live", startsAt: start, endsAt: new Date(start.getTime() + 2 * 3600_000) },
    });

    const early = new Date(start.getTime() - 30 * 60_000);
    const inWindow = new Date(start.getTime() - 10 * 60_000);
    const after = new Date(start.getTime() + 3 * 3600_000);
    expect(await canJoinLiveClass(db, s, live.id, early)).toBe(false);
    expect(await canJoinLiveClass(db, s, live.id, inWindow)).toBe(true);
    expect(await canJoinLiveClass(db, s, live.id, after)).toBe(false);
    expect(await canJoinLiveClass(db, outsider, live.id, inWindow)).toBe(false);

    await db.liveClass.update({ where: { id: live.id }, data: { status: "CANCELLED" } });
    expect(await canJoinLiveClass(db, s, live.id, inWindow)).toBe(false);
  });
});

describe("canSeeAttemptAnswers", () => {
  async function setup(answerRelease: "AFTER_SUBMIT" | "AFTER_CLOSE" | "NEVER", closesAt?: Date) {
    const { course } = await makeCourseWithLesson(db);
    const s = await makeUser(db, ["STUDENT"]);
    await enrol(s.id, course.id);
    const assessment = await db.assessment.create({
      data: { type: "EXAM", title: "Term test", courseId: course.id, status: "PUBLISHED", answerRelease, closesAt },
    });
    const attempt = await db.attempt.create({
      data: { mode: "ASSESSMENT", assessmentId: assessment.id, studentId: s.id, seed: 42 },
    });
    return { course, s, attempt };
  }

  it("never reveals answers while the attempt is in progress", async () => {
    const { s, attempt } = await setup("AFTER_SUBMIT");
    expect(await canSeeAttemptAnswers(db, s, attempt.id)).toBe(false);
    await db.attempt.update({ where: { id: attempt.id }, data: { status: "SUBMITTED", submittedAt: new Date() } });
    expect(await canSeeAttemptAnswers(db, s, attempt.id)).toBe(true);
  });

  it("waits for the exam to close when release is AFTER_CLOSE", async () => {
    const closesAt = new Date(Date.now() + DAY);
    const { s, attempt } = await setup("AFTER_CLOSE", closesAt);
    await db.attempt.update({ where: { id: attempt.id }, data: { status: "SUBMITTED" } });
    expect(await canSeeAttemptAnswers(db, s, attempt.id)).toBe(false);
    expect(await canSeeAttemptAnswers(db, s, attempt.id, new Date(closesAt.getTime() + 1))).toBe(true);
  });

  it("does not show another student's answers", async () => {
    const { attempt } = await setup("AFTER_SUBMIT");
    await db.attempt.update({ where: { id: attempt.id }, data: { status: "SUBMITTED" } });
    const other = await makeUser(db, ["STUDENT"]);
    expect(await canSeeAttemptAnswers(db, other, attempt.id)).toBe(false);
  });
});
