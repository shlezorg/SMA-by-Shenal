import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { ForbiddenError } from "@/lib/auth/permissions";
import {
  getPublishedCourse,
  listActiveGrades,
  listActivePlans,
  listPublishedCourses,
  listUpcomingClasses,
} from "@/modules/public/catalogue";
import { listEnquiries, setEnquiryStatus, submitEnquiry } from "@/modules/public/enquiries";
import { makeCourseWithLesson, makeUser, resetDb, testDb } from "./helpers";

const db = testDb();
beforeEach(() => resetDb(db));
afterAll(() => db.$disconnect());

describe("public catalogue", () => {
  it("shows only published courses in active grades, and only published lessons", async () => {
    const pub = await makeCourseWithLesson(db);
    await db.lesson.create({ data: { topicId: pub.topic.id, title: "Draft lesson", status: "DRAFT" } });
    const draft = await makeCourseWithLesson(db, { coursePublished: false });

    const list = await listPublishedCourses(db);
    expect(list.map((c) => c.id)).toEqual([pub.course.id]);
    expect(await getPublishedCourse(db, draft.course.slug)).toBeNull();

    const detail = await getPublishedCourse(db, pub.course.slug);
    const lessons = detail!.subjects.flatMap((s) => s.topics.flatMap((t) => t.lessons.map((l) => l.title)));
    expect(lessons).toEqual(["Solving for x"]);

    await db.grade.update({ where: { id: pub.grade.id }, data: { isActive: false } });
    expect(await listPublishedCourses(db)).toEqual([]);
    expect(await getPublishedCourse(db, pub.course.slug)).toBeNull();
  });

  it("filters by grade and medium, and counts published courses per grade", async () => {
    const a = await makeCourseWithLesson(db);
    expect(await listPublishedCourses(db, { gradeLevel: a.grade.level, medium: "SINHALA" })).toHaveLength(1);
    expect(await listPublishedCourses(db, { gradeLevel: a.grade.level, medium: "ENGLISH" })).toHaveLength(0);
    expect(await listPublishedCourses(db, { gradeLevel: 99 })).toHaveLength(0);
    const grades = await listActiveGrades(db);
    expect(grades.find((g) => g.id === a.grade.id)?.courseCount).toBe(1);
  });

  it("lists active plans, hiding inactive ones and plans for unpublished courses", async () => {
    const pub = await makeCourseWithLesson(db);
    const draft = await makeCourseWithLesson(db, { coursePublished: false });
    const base = { amountMinor: 100000, interval: "MONTH" as const };
    await db.plan.createMany({
      data: [
        { ...base, code: "P1", name: "Published course plan", courseId: pub.course.id },
        { ...base, code: "P2", name: "General plan" },
        { ...base, code: "P3", name: "Inactive plan", isActive: false },
        { ...base, code: "P4", name: "Draft course plan", courseId: draft.course.id },
      ],
    });
    expect((await listActivePlans(db)).map((p) => p.name).sort()).toEqual(["General plan", "Published course plan"]);
    expect((await listActivePlans(db, { courseId: pub.course.id })).map((p) => p.name)).toEqual(["Published course plan"]);
  });

  it("lists upcoming classes without join links or passcodes", async () => {
    const { course } = await makeCourseWithLesson(db);
    const now = new Date("2026-12-18T10:00:00Z");
    const at = (h: number) => new Date(now.getTime() + h * 3_600_000);
    await db.liveClass.createMany({
      data: [
        { courseId: course.id, title: "Soon", startsAt: at(2), endsAt: at(3), joinUrl: "https://zoom.example/j/1", passcode: "secret" },
        { courseId: course.id, title: "Cancelled", startsAt: at(4), endsAt: at(5), status: "CANCELLED" },
        { courseId: course.id, title: "Past", startsAt: at(-3), endsAt: at(-2) },
        { courseId: course.id, title: "Too far", startsAt: at(24 * 30), endsAt: at(24 * 30 + 1) },
      ],
    });
    const list = await listUpcomingClasses(db, now, 14);
    expect(list.map((c) => c.title)).toEqual(["Soon"]);
    const json = JSON.stringify(list);
    expect(json).not.toContain("zoom.example");
    expect(json).not.toContain("secret");
  });
});

describe("contact enquiries", () => {
  const input = { name: "Nimal Perera", email: "nimal@example.com", topic: "FEES" as const, message: "What are the fees?" };

  it("stores real messages and silently drops honeypot hits", async () => {
    expect(await submitEnquiry(db, input)).toEqual({ stored: true });
    expect(await submitEnquiry(db, { ...input, website: "spam" })).toEqual({ stored: false });
    expect(await db.enquiry.count()).toBe(1);
  });

  it("only admins can read and close messages; changes are audited", async () => {
    await submitEnquiry(db, input);
    const id = (await db.enquiry.findFirstOrThrow()).id;
    const admin = await makeUser(db, ["ACADEMY_ADMIN"]);
    const teacher = await makeUser(db, ["TEACHER"]);
    const student = await makeUser(db, ["STUDENT"]);

    await expect(listEnquiries(db, teacher)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(listEnquiries(db, student)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(listEnquiries(db, null)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(setEnquiryStatus(db, teacher, id, "HANDLED")).rejects.toBeInstanceOf(ForbiddenError);

    expect((await listEnquiries(db, admin)).map((e) => e.id)).toEqual([id]);
    expect(await setEnquiryStatus(db, admin, id, "HANDLED")).toEqual({ changed: true });
    const row = await db.enquiry.findUniqueOrThrow({ where: { id } });
    expect(row.status).toBe("HANDLED");
    expect(row.handledById).toBe(admin.id);
    expect(await listEnquiries(db, admin)).toEqual([]);
    expect((await listEnquiries(db, admin, "HANDLED")).map((e) => e.id)).toEqual([id]);

    expect(await setEnquiryStatus(db, admin, id, "NEW")).toEqual({ changed: true });
    expect((await db.enquiry.findUniqueOrThrow({ where: { id } })).handledAt).toBeNull();
    expect(await db.auditLog.count({ where: { action: "enquiry.status", entityId: id } })).toBe(2);
  });

  it("the database rejects inconsistent or oversized rows", async () => {
    await expect(db.enquiry.create({ data: { ...input, status: "HANDLED" } })).rejects.toThrow();
    await expect(db.enquiry.create({ data: { ...input, message: "x".repeat(4001) } })).rejects.toThrow();
  });
});
