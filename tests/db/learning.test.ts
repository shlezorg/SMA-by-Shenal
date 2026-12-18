import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { ForbiddenError } from "@/lib/auth/permissions";
import {
  decideEnrolment,
  EnrolmentError,
  listJoinableCourses,
  listMyCourses,
  listPendingEnrolments,
  requestEnrolment,
} from "@/modules/learning/enrolment";
import {
  continueLearning,
  getStudentCourse,
  getStudentLesson,
  listBookmarks,
  recordLessonView,
  setBookmark,
  setLessonCompleted,
} from "@/modules/learning/lessons";
import { listNotifications, markNotificationsRead, unreadCount } from "@/modules/notifications";
import { makeCourseWithLesson, makeUser, resetDb, testDb } from "./helpers";

const db = testDb();
beforeEach(() => resetDb(db));
afterAll(() => db.$disconnect());

async function setup(opts: { isFree?: boolean } = {}) {
  const c = await makeCourseWithLesson(db);
  if (opts.isFree) await db.course.update({ where: { id: c.course.id }, data: { isFree: true } });
  const lesson2 = await db.lesson.create({
    data: { topicId: c.topic.id, title: "Second", status: "PUBLISHED", sortOrder: 1, description: "Solve $x+1=2$." },
  });
  await db.lesson.create({ data: { topicId: c.topic.id, title: "Draft", status: "DRAFT", sortOrder: 2 } });
  const student = await makeUser(db, ["STUDENT"]);
  await db.studentProfile.create({ data: { userId: student.id, studentCode: `SMA-T-${student.id.slice(0, 5)}`, gradeId: c.grade.id, medium: "SINHALA" } });
  return { ...c, lesson2, student };
}

describe("enrolment", () => {
  it("free courses open immediately; joining twice is harmless", async () => {
    const { course, student } = await setup({ isFree: true });
    expect(await requestEnrolment(db, student, course.id)).toEqual({ status: "ACTIVE", created: true });
    expect(await requestEnrolment(db, student, course.id)).toEqual({ status: "ACTIVE", created: false });
    const mine = await listMyCourses(db, student);
    expect(mine.active.map((e) => e.course.id)).toEqual([course.id]);
    expect(mine.active[0]!.totalLessons).toBe(2); // the draft lesson is not counted
    expect(await listJoinableCourses(db, student)).toEqual([]);
  });

  it("paid courses wait for an admin; approval notifies the student and is audited", async () => {
    const { course, lesson, student } = await setup();
    expect((await requestEnrolment(db, student, course.id)).status).toBe("PENDING");
    await expect(getStudentLesson(db, student, lesson.id)).rejects.toBeInstanceOf(ForbiddenError);

    const admin = await makeUser(db, ["ACADEMY_ADMIN"]);
    const teacher = await makeUser(db, ["TEACHER"]);
    await expect(listPendingEnrolments(db, teacher)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(listPendingEnrolments(db, student)).rejects.toBeInstanceOf(ForbiddenError);
    const pending = await listPendingEnrolments(db, admin);
    expect(pending).toHaveLength(1);

    await expect(decideEnrolment(db, student, pending[0]!.id, "approve")).rejects.toBeInstanceOf(ForbiddenError);
    expect(await decideEnrolment(db, admin, pending[0]!.id, "approve")).toEqual({ changed: true, status: "ACTIVE" });
    expect((await getStudentLesson(db, student, lesson.id)).title).toBe("Solving for x");
    expect((await listNotifications(db, student))[0]!.link).toBe(`/student/courses/${course.slug}`);
    expect(await db.auditLog.count({ where: { action: "enrolment.approve" } })).toBe(1);
  });

  it("rejected requests can be made again; unpublished courses cannot be joined", async () => {
    const { course, student } = await setup();
    await requestEnrolment(db, student, course.id);
    const admin = await makeUser(db, ["ACADEMY_ADMIN"]);
    const [p] = await listPendingEnrolments(db, admin);
    await decideEnrolment(db, admin, p!.id, "reject");
    expect((await requestEnrolment(db, student, course.id)).status).toBe("PENDING");

    const draft = await makeCourseWithLesson(db, { coursePublished: false });
    await expect(requestEnrolment(db, student, draft.course.id)).rejects.toBeInstanceOf(EnrolmentError);
  });

  it("pending (unapproved) accounts and non-students cannot enrol", async () => {
    const { course } = await setup({ isFree: true });
    const pendingUser = await makeUser(db, ["STUDENT"], "PENDING");
    const parent = await makeUser(db, ["PARENT"]);
    await expect(requestEnrolment(db, pendingUser, course.id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(requestEnrolment(db, parent, course.id)).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("lessons and progress", () => {
  it("tracks views, completion, continue-learning and course progress", async () => {
    const { course, lesson, lesson2, student } = await setup({ isFree: true });
    await requestEnrolment(db, student, course.id);

    const view = await getStudentLesson(db, student, lesson.id);
    expect(view.previous).toBeNull();
    expect(view.next?.id).toBe(lesson2.id);
    expect(view.count).toBe(2);

    await recordLessonView(db, student, lesson.id);
    expect((await continueLearning(db, student))?.lessonId).toBe(lesson.id);

    await setLessonCompleted(db, student, lesson.id, true);
    expect(await continueLearning(db, student)).toBeNull();
    const c = await getStudentCourse(db, student, course.slug);
    expect(c.completedLessons).toBe(1);
    expect(c.percent).toBe(50);
    expect(c.nextLessonId).toBe(lesson2.id);

    await setLessonCompleted(db, student, lesson.id, false);
    expect((await getStudentCourse(db, student, course.slug)).completedLessons).toBe(0);
    expect(await db.activityEvent.count({ where: { userId: student.id, type: "LESSON_COMPLETED" } })).toBe(1);
  });

  it("students cannot read, complete or bookmark lessons they have no access to", async () => {
    const { lesson, student } = await setup();
    await expect(getStudentLesson(db, student, lesson.id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(recordLessonView(db, student, lesson.id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(setLessonCompleted(db, student, lesson.id, true)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(setBookmark(db, student, lesson.id, true)).rejects.toBeInstanceOf(ForbiddenError);
    const draft = await db.lesson.findFirstOrThrow({ where: { title: "Draft" } });
    await expect(getStudentLesson(db, student, draft.id)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("free previews open without enrolment", async () => {
    const { lesson, student } = await setup();
    await db.lesson.update({ where: { id: lesson.id }, data: { isPreview: true } });
    expect((await getStudentLesson(db, student, lesson.id)).isPreview).toBe(true);
  });

  it("shows only safe resources", async () => {
    const { course, lesson, student } = await setup({ isFree: true });
    await requestEnrolment(db, student, course.id);
    await db.lessonResource.createMany({
      data: [
        { lessonId: lesson.id, type: "VIDEO", title: "Good video", videoProvider: "YOUTUBE", videoId: "dQw4w9WgXcQ" },
        { lessonId: lesson.id, type: "VIDEO", title: "Bad id", videoProvider: "YOUTUBE", videoId: "<script>" },
        { lessonId: lesson.id, type: "LINK", title: "Good link", url: "https://example.com" },
        { lessonId: lesson.id, type: "LINK", title: "Bad link", url: "javascript:alert(1)" },
      ],
    });
    const v = await getStudentLesson(db, student, lesson.id);
    expect(v.videos.map((x) => x.title)).toEqual(["Good video"]);
    expect(v.links.map((x) => x.title)).toEqual(["Good link"]);
  });

  it("bookmarks are private and disappear when access ends", async () => {
    const { course, lesson, student } = await setup({ isFree: true });
    await requestEnrolment(db, student, course.id);
    await setBookmark(db, student, lesson.id, true);
    await setBookmark(db, student, lesson.id, true);
    expect((await listBookmarks(db, student)).map((b) => b.lessonId)).toEqual([lesson.id]);

    const other = await makeUser(db, ["STUDENT"]);
    expect(await listBookmarks(db, other)).toEqual([]);

    await db.enrolment.updateMany({ where: { studentId: student.id }, data: { status: "EXPIRED" } });
    expect(await listBookmarks(db, student)).toEqual([]);
  });
});

describe("notifications", () => {
  it("users only see and change their own notifications", async () => {
    const a = await makeUser(db, ["STUDENT"]);
    const b = await makeUser(db, ["STUDENT"]);
    const n = await db.notification.create({ data: { userId: a.id, type: "SYSTEM", title: "Hello" } });
    expect(await unreadCount(db, a)).toBe(1);
    expect(await listNotifications(db, b)).toEqual([]);
    await markNotificationsRead(db, b, [n.id]);
    expect(await unreadCount(db, a)).toBe(1);
    await markNotificationsRead(db, a, "all");
    expect(await unreadCount(db, a)).toBe(0);
  });
});
