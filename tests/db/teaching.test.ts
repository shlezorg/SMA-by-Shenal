import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { ForbiddenError } from "@/lib/auth/permissions";
import { getStudentCourse, getStudentLesson } from "@/modules/learning/lessons";
import {
  addLinkResource,
  addVideoResource,
  ContentError,
  createLesson,
  createSubject,
  createTopic,
  deleteLesson,
  deleteResource,
  deleteSubject,
  deleteTopic,
  getCourseForStaff,
  listCourseStudents,
  listManagedCourses,
  moveLesson,
  moveResource,
  moveSubject,
  renameTopic,
  setLessonStatus,
  updateLesson,
} from "@/modules/teaching/content";
import { authorizeFileDownload, confirmLessonUpload, prepareLessonUpload, type FileStorage } from "@/modules/teaching/files";
import { makeCourseWithLesson, makeUser, resetDb, testDb } from "./helpers";

const db = testDb();
beforeEach(() => resetDb(db));
afterAll(() => db.$disconnect());

/** In-memory stand-in for R2: records what the code asks it to do. */
function fakeStorage() {
  const objects = new Map<string, { size: number; contentType: string }>();
  const deleted: string[] = [];
  const storage: FileStorage = {
    presignUpload: async (key, type) => `https://storage.test/${key}?type=${encodeURIComponent(type)}&sig=x`,
    headObject: async (key) => objects.get(key) ?? null,
    deleteObject: async (key) => {
      deleted.push(key);
      objects.delete(key);
    },
  };
  return { storage, objects, deleted };
}

async function setup() {
  const c = await makeCourseWithLesson(db);
  const teacher = await makeUser(db, ["TEACHER"]);
  await db.courseTeacher.create({ data: { courseId: c.course.id, teacherId: teacher.id } });
  const otherTeacher = await makeUser(db, ["TEACHER"]);
  const admin = await makeUser(db, ["ACADEMY_ADMIN"]);
  const student = await makeUser(db, ["STUDENT"]);
  return { ...c, teacher, otherTeacher, admin, student };
}

describe("course access", () => {
  it("teachers see only their courses; admins see all; students none", async () => {
    const { course, teacher, otherTeacher, admin, student } = await setup();
    const other = await makeCourseWithLesson(db);
    expect((await listManagedCourses(db, teacher)).map((c) => c.id)).toEqual([course.id]);
    expect(await listManagedCourses(db, otherTeacher)).toEqual([]);
    expect((await listManagedCourses(db, admin)).map((c) => c.id).sort()).toEqual([course.id, other.course.id].sort());
    await expect(listManagedCourses(db, student)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(getCourseForStaff(db, otherTeacher, course.id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(createSubject(db, otherTeacher, course.id, "Geometry")).rejects.toBeInstanceOf(ForbiddenError);
    await expect(createSubject(db, student, course.id, "Geometry")).rejects.toBeInstanceOf(ForbiddenError);
    expect(await db.subject.count({ where: { courseId: course.id } })).toBe(1);
  });

  it("counts published and draft lessons and active students from real rows", async () => {
    const { course, topic, teacher, student } = await setup();
    await createLesson(db, teacher, topic.id, "Another");
    await db.enrolment.create({ data: { studentId: student.id, courseId: course.id, status: "ACTIVE", source: "MANUAL" } });
    const [c] = await listManagedCourses(db, teacher);
    expect(c).toMatchObject({ publishedLessons: 1, draftLessons: 1, activeStudents: 1 });
  });
});

describe("outline editing", () => {
  it("creates, renames and reorders subjects, topics and lessons", async () => {
    const { course, subject, topic, lesson, teacher } = await setup();
    const geo = await createSubject(db, teacher, course.id, "  Geometry ");
    expect((await db.subject.findUniqueOrThrow({ where: { id: geo.id } })).title).toBe("Geometry");
    await moveSubject(db, teacher, geo.id, "up");
    expect((await getCourseForStaff(db, teacher, course.id)).subjects.map((s) => s.id)).toEqual([geo.id, subject.id]);
    expect(await moveSubject(db, teacher, geo.id, "up")).toBe(false);

    await renameTopic(db, teacher, topic.id, "Equations");
    const l2 = await createLesson(db, teacher, topic.id, "Word problems");
    expect((await db.lesson.findUniqueOrThrow({ where: { id: l2.id } })).status).toBe("DRAFT");
    await moveLesson(db, teacher, l2.id, "up");
    const outline = await getCourseForStaff(db, teacher, course.id);
    expect(outline.subjects[1]!.topics[0]!.title).toBe("Equations");
    expect(outline.subjects[1]!.topics[0]!.lessons.map((l) => l.id)).toEqual([l2.id, lesson.id]);
  });

  it("validates titles and refuses to delete subjects or topics that still hold content", async () => {
    const { course, subject, topic, teacher } = await setup();
    await expect(createSubject(db, teacher, course.id, "x")).rejects.toThrow(/at least 2/);
    await expect(deleteSubject(db, teacher, subject.id)).rejects.toBeInstanceOf(ContentError);
    await expect(deleteTopic(db, teacher, topic.id)).rejects.toBeInstanceOf(ContentError);
    const empty = await createTopic(db, teacher, subject.id, "Empty topic");
    await deleteTopic(db, teacher, empty.id);
    expect(await db.topic.count()).toBe(1);
  });
});

describe("lessons", () => {
  it("saves notes and only shows lessons to students once published", async () => {
    const { course, topic, teacher, student } = await setup();
    await db.enrolment.create({ data: { studentId: student.id, courseId: course.id, status: "ACTIVE", source: "MANUAL" } });
    const { id } = await createLesson(db, teacher, topic.id, "Quadratics");
    await updateLesson(db, teacher, id, { title: "Quadratics", description: "Solve $x^2=4$.", isPreview: false, durationMin: "25" });
    expect(await db.lesson.findUniqueOrThrow({ where: { id }, select: { durationSec: true, description: true } })).toEqual({ durationSec: 1500, description: "Solve $x^2=4$." });
    await expect(updateLesson(db, teacher, id, { title: "Quadratics", description: "", isPreview: false, durationMin: "0" })).rejects.toThrow();

    await expect(getStudentLesson(db, student, id)).rejects.toBeInstanceOf(ForbiddenError);
    await setLessonStatus(db, teacher, id, "PUBLISHED");
    expect((await getStudentLesson(db, student, id)).title).toBe("Quadratics");
    const published = await db.lesson.findUniqueOrThrow({ where: { id } });
    expect(published.publishedAt).not.toBeNull();
    expect((await getStudentCourse(db, student, course.slug)).totalLessons).toBe(2);
    expect(await db.auditLog.count({ where: { action: "lesson.status", entityId: id } })).toBe(1);

    await setLessonStatus(db, teacher, id, "ARCHIVED");
    await expect(getStudentLesson(db, student, id)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("deletes only unused drafts and reports their stored files", async () => {
    const { lesson, topic, teacher } = await setup();
    await expect(deleteLesson(db, teacher, lesson.id)).rejects.toBeInstanceOf(ContentError); // published
    const { id } = await createLesson(db, teacher, topic.id, "Scratch");
    const { storage, objects } = fakeStorage();
    const { key } = await prepareLessonUpload(db, teacher, storage, id, { name: "sheet.pdf", type: "application/pdf", size: 10 });
    objects.set(key, { size: 10, contentType: "application/pdf" });
    await confirmLessonUpload(db, teacher, storage, id, { key, originalName: "sheet.pdf" });
    expect(await deleteLesson(db, teacher, id)).toEqual({ orphanedKeys: [key] });
    expect(await db.fileObject.count()).toBe(0);
    expect(await db.lesson.count({ where: { id } })).toBe(0);
  });
});

describe("resources", () => {
  it("adds videos from YouTube or Vimeo links and web links, then reorders and removes them", async () => {
    const { lesson, teacher, otherTeacher } = await setup();
    const v = await addVideoResource(db, teacher, lesson.id, { url: "https://youtu.be/dQw4w9WgXcQ" });
    const vimeo = await addVideoResource(db, teacher, lesson.id, { url: "https://vimeo.com/123456789/abcdef1234", title: "Worked examples" });
    await expect(addVideoResource(db, teacher, lesson.id, { url: "https://example.com/video.mp4" })).rejects.toBeInstanceOf(ContentError);
    await expect(addLinkResource(db, teacher, lesson.id, { url: "javascript:alert(1)", title: "Bad" })).rejects.toBeInstanceOf(ContentError);
    const link = await addLinkResource(db, teacher, lesson.id, { url: "https://www.desmos.com/calculator", title: "Desmos" });
    await expect(addLinkResource(db, otherTeacher, lesson.id, { url: "https://a.test", title: "Nope" })).rejects.toBeInstanceOf(ForbiddenError);

    const rows = await db.lessonResource.findMany({ where: { lessonId: lesson.id }, orderBy: { sortOrder: "asc" } });
    expect(rows.map((r) => [r.type, r.videoProvider, r.videoId, r.title])).toEqual([
      ["VIDEO", "YOUTUBE", "dQw4w9WgXcQ", "Lesson video"],
      ["VIDEO", "VIMEO", "123456789:abcdef1234", "Worked examples"],
      ["LINK", null, null, "Desmos"],
    ]);
    await moveResource(db, teacher, link.id, "up");
    expect((await db.lessonResource.findMany({ where: { lessonId: lesson.id }, orderBy: { sortOrder: "asc" } })).map((r) => r.id)).toEqual([v.id, link.id, vimeo.id]);
    expect(await deleteResource(db, teacher, v.id)).toEqual({ orphanedKey: null });
    expect(await db.lessonResource.count()).toBe(2);
  });
});

describe("file uploads", () => {
  it("signs uploads only for allowed types and sizes, for staff of the course", async () => {
    const { lesson, teacher, otherTeacher, student } = await setup();
    const { storage } = fakeStorage();
    const r = await prepareLessonUpload(db, teacher, storage, lesson.id, { name: "Week 1 – notes!.pdf", type: "application/pdf", size: 2048 });
    expect(r.key).toMatch(new RegExp(`^lessons/${lesson.id}/[0-9a-f-]{36}/Week-1-notes\\.pdf$`));
    expect(r.uploadUrl).toContain(r.key);
    await expect(prepareLessonUpload(db, teacher, storage, lesson.id, { name: "a.exe", type: "application/x-msdownload", size: 10 })).rejects.toBeInstanceOf(ContentError);
    await expect(prepareLessonUpload(db, teacher, storage, lesson.id, { name: "big.pdf", type: "application/pdf", size: 26 * 1024 * 1024 })).rejects.toBeInstanceOf(ContentError);
    await expect(prepareLessonUpload(db, otherTeacher, storage, lesson.id, { name: "a.pdf", type: "application/pdf", size: 10 })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(prepareLessonUpload(db, student, storage, lesson.id, { name: "a.pdf", type: "application/pdf", size: 10 })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("confirms only objects that really arrived with an allowed type, and deletes the rest", async () => {
    const { lesson, teacher } = await setup();
    const other = await makeCourseWithLesson(db);
    const { storage, objects, deleted } = fakeStorage();
    const { key } = await prepareLessonUpload(db, teacher, storage, lesson.id, { name: "notes.pdf", type: "application/pdf", size: 100 });

    await expect(confirmLessonUpload(db, teacher, storage, lesson.id, { key, originalName: "notes.pdf" })).rejects.toThrow(/did not finish/);
    await expect(confirmLessonUpload(db, teacher, storage, other.lesson.id, { key, originalName: "notes.pdf" })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(confirmLessonUpload(db, teacher, storage, lesson.id, { key: "lessons/../secret", originalName: "x" })).rejects.toBeInstanceOf(ContentError);

    objects.set(key, { size: 100, contentType: "text/html" });
    await expect(confirmLessonUpload(db, teacher, storage, lesson.id, { key, originalName: "notes.pdf" })).rejects.toBeInstanceOf(ContentError);
    expect(deleted).toEqual([key]);

    objects.set(key, { size: 100, contentType: "application/pdf" });
    const res = await confirmLessonUpload(db, teacher, storage, lesson.id, { key, originalName: "notes.pdf" });
    const file = await db.fileObject.findUniqueOrThrow({ where: { id: res.fileId! } });
    expect(file).toMatchObject({ storageKey: key, mimeType: "application/pdf", sizeBytes: 100, visibility: "PRIVATE", uploadedById: teacher.id });
    await expect(confirmLessonUpload(db, teacher, storage, lesson.id, { key, originalName: "notes.pdf" })).rejects.toThrow(/already/);

    expect(await deleteResource(db, teacher, res.id)).toEqual({ orphanedKey: key });
    expect(await db.fileObject.count()).toBe(0);
  });

  it("lets only students with lesson access download, and logs each download", async () => {
    const { course, lesson, teacher, student } = await setup();
    const outsider = await makeUser(db, ["STUDENT"]);
    const { storage, objects } = fakeStorage();
    const { key } = await prepareLessonUpload(db, teacher, storage, lesson.id, { name: "w.png", type: "image/png", size: 5 });
    objects.set(key, { size: 5, contentType: "image/png" });
    const { fileId } = await confirmLessonUpload(db, teacher, storage, lesson.id, { key, originalName: "w.png" });
    await db.enrolment.create({ data: { studentId: student.id, courseId: course.id, status: "ACTIVE", source: "MANUAL" } });

    expect(await authorizeFileDownload(db, null, fileId!)).toBeNull();
    expect(await authorizeFileDownload(db, outsider, fileId!)).toBeNull();
    expect(await authorizeFileDownload(db, student, fileId!)).toEqual({ key, name: "w.png", mimeType: "image/png", lessonId: lesson.id });
    expect(await authorizeFileDownload(db, teacher, fileId!)).not.toBeNull();
    expect(await db.activityEvent.count({ where: { type: "RESOURCE_DOWNLOADED", userId: student.id } })).toBe(1);
    expect((await getStudentLesson(db, student, lesson.id)).files).toHaveLength(1);
  });
});

describe("student progress for teachers", () => {
  it("lists active students with progress and no contact details", async () => {
    const { course, lesson, teacher, otherTeacher, student } = await setup();
    const pending = await makeUser(db, ["STUDENT"]);
    await db.enrolment.create({ data: { studentId: student.id, courseId: course.id, status: "ACTIVE", source: "MANUAL" } });
    await db.enrolment.create({ data: { studentId: pending.id, courseId: course.id, status: "PENDING", source: "MANUAL" } });
    await db.lessonProgress.create({ data: { studentId: student.id, lessonId: lesson.id, status: "COMPLETED" } });

    const r = await listCourseStudents(db, teacher, course.id);
    expect(r.totalLessons).toBe(1);
    expect(r.students).toHaveLength(1);
    expect(r.students[0]).toMatchObject({ id: student.id, completed: 1 });
    expect(Object.keys(r.students[0]!).sort()).toEqual(["completed", "enrolledAt", "id", "lastActive", "name", "studentCode"]);
    await expect(listCourseStudents(db, otherTeacher, course.id)).rejects.toBeInstanceOf(ForbiddenError);
  });
});
