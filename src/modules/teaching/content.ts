import { z } from "zod";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { ForbiddenError, requirePermission, type Viewer } from "@/lib/auth/permissions";
import { canManageCourse } from "@/lib/auth/scope";
import { parseVideoUrl } from "@/modules/learning/video";

/**
 * Course content management for teachers (their assigned courses) and admins
 * (all courses). Every function resolves the course that owns the record and
 * checks `content.manage` plus `canManageCourse` before reading or writing.
 */

type Db = PrismaClient;
type Tx = Prisma.TransactionClient;

export class ContentError extends Error {
  readonly status = 400;
}
export class NotFoundError extends Error {
  readonly status = 404;
}

async function assertCourse(db: Db, viewer: Viewer | null, courseId: string): Promise<Viewer> {
  requirePermission(viewer, "content.manage");
  if (!(await canManageCourse(db, viewer, courseId))) throw new ForbiddenError("You do not teach this course.");
  return viewer;
}

async function courseOfSubject(db: Db, id: string) {
  const s = await db.subject.findUnique({ where: { id }, select: { courseId: true } });
  if (!s) throw new NotFoundError("Subject not found.");
  return s.courseId;
}
async function courseOfTopic(db: Db, id: string) {
  const t = await db.topic.findUnique({ where: { id }, select: { subject: { select: { courseId: true } } } });
  if (!t) throw new NotFoundError("Topic not found.");
  return t.subject.courseId;
}
export async function courseOfLesson(db: Db, id: string) {
  const l = await db.lesson.findUnique({ where: { id }, select: { topic: { select: { subject: { select: { courseId: true } } } } } });
  if (!l) throw new NotFoundError("Lesson not found.");
  return l.topic.subject.courseId;
}

export const titleSchema = z.string().trim().min(2, "Use at least 2 characters.").max(160, "Use 160 characters or fewer.");

// ---------------------------------------------------------------------------
// Courses
// ---------------------------------------------------------------------------

/** Courses the viewer can manage, with lesson counts and active students. */
export async function listManagedCourses(db: Db, viewer: Viewer | null) {
  requirePermission(viewer, "content.manage");
  const admin = viewer.roles.some((r) => r === "SUPER_ADMIN" || r === "ACADEMY_ADMIN");
  const courses = await db.course.findMany({
    where: admin ? {} : { teachers: { some: { teacherId: viewer.id } } },
    orderBy: [{ grade: { level: "asc" } }, { sortOrder: "asc" }, { title: "asc" }],
    select: {
      id: true,
      title: true,
      status: true,
      medium: true,
      grade: { select: { name: true } },
      _count: { select: { enrolments: { where: { status: "ACTIVE" } } } },
      subjects: { select: { topics: { select: { lessons: { select: { status: true } } } } } },
    },
  });
  return courses.map((c) => {
    const lessons = c.subjects.flatMap((s) => s.topics.flatMap((t) => t.lessons));
    return {
      id: c.id,
      title: c.title,
      status: c.status,
      medium: c.medium,
      grade: c.grade,
      activeStudents: c._count.enrolments,
      publishedLessons: lessons.filter((l) => l.status === "PUBLISHED").length,
      draftLessons: lessons.filter((l) => l.status === "DRAFT").length,
    };
  });
}

/** Full outline for staff, including drafts. */
export async function getCourseForStaff(db: Db, viewer: Viewer | null, courseId: string) {
  await assertCourse(db, viewer, courseId);
  const course = await db.course.findUnique({
    where: { id: courseId },
    select: {
      id: true,
      slug: true,
      title: true,
      status: true,
      medium: true,
      grade: { select: { name: true } },
      subjects: {
        orderBy: { sortOrder: "asc" },
        select: {
          id: true,
          title: true,
          topics: {
            orderBy: { sortOrder: "asc" },
            select: {
              id: true,
              title: true,
              lessons: {
                orderBy: { sortOrder: "asc" },
                select: { id: true, title: true, status: true, isPreview: true, _count: { select: { resources: true } } },
              },
            },
          },
        },
      },
    },
  });
  if (!course) throw new NotFoundError("Course not found.");
  return course;
}

// ---------------------------------------------------------------------------
// Ordering helper: renumber siblings 0..n, then swap with the neighbour.
// ---------------------------------------------------------------------------

type Sibling = { id: string; sortOrder: number };
async function reorder(
  siblings: Sibling[],
  id: string,
  direction: "up" | "down",
  update: (id: string, sortOrder: number) => Promise<unknown>,
) {
  const list = [...siblings].sort((a, b) => a.sortOrder - b.sortOrder);
  const i = list.findIndex((s) => s.id === id);
  const j = direction === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= list.length) return false;
  [list[i], list[j]] = [list[j]!, list[i]!];
  for (const [n, s] of list.entries()) if (s.sortOrder !== n) await update(s.id, n);
  return true;
}

async function nextOrder(rows: { sortOrder: number }[]) {
  return rows.reduce((m, r) => Math.max(m, r.sortOrder + 1), 0);
}

// ---------------------------------------------------------------------------
// Subjects and topics
// ---------------------------------------------------------------------------

export async function createSubject(db: Db, viewer: Viewer | null, courseId: string, title: string) {
  await assertCourse(db, viewer, courseId);
  const t = titleSchema.parse(title);
  const sortOrder = await nextOrder(await db.subject.findMany({ where: { courseId }, select: { sortOrder: true } }));
  return db.subject.create({ data: { courseId, title: t, sortOrder }, select: { id: true } });
}

export async function renameSubject(db: Db, viewer: Viewer | null, id: string, title: string) {
  await assertCourse(db, viewer, await courseOfSubject(db, id));
  await db.subject.update({ where: { id }, data: { title: titleSchema.parse(title) } });
}

/** Only an empty subject can be deleted, so lessons are never lost by accident. */
export async function deleteSubject(db: Db, viewer: Viewer | null, id: string) {
  await assertCourse(db, viewer, await courseOfSubject(db, id));
  if ((await db.topic.count({ where: { subjectId: id } })) > 0) throw new ContentError("Remove the topics in this subject first.");
  await db.subject.delete({ where: { id } });
}

export async function moveSubject(db: Db, viewer: Viewer | null, id: string, direction: "up" | "down") {
  const courseId = await courseOfSubject(db, id);
  await assertCourse(db, viewer, courseId);
  const siblings = await db.subject.findMany({ where: { courseId }, select: { id: true, sortOrder: true } });
  return db.$transaction((tx) => reorder(siblings, id, direction, (sid, sortOrder) => tx.subject.update({ where: { id: sid }, data: { sortOrder } })));
}

export async function createTopic(db: Db, viewer: Viewer | null, subjectId: string, title: string) {
  await assertCourse(db, viewer, await courseOfSubject(db, subjectId));
  const t = titleSchema.parse(title);
  const sortOrder = await nextOrder(await db.topic.findMany({ where: { subjectId }, select: { sortOrder: true } }));
  return db.topic.create({ data: { subjectId, title: t, sortOrder }, select: { id: true } });
}

export async function renameTopic(db: Db, viewer: Viewer | null, id: string, title: string) {
  await assertCourse(db, viewer, await courseOfTopic(db, id));
  await db.topic.update({ where: { id }, data: { title: titleSchema.parse(title) } });
}

export async function deleteTopic(db: Db, viewer: Viewer | null, id: string) {
  await assertCourse(db, viewer, await courseOfTopic(db, id));
  if ((await db.lesson.count({ where: { topicId: id } })) > 0) throw new ContentError("Remove the lessons in this topic first.");
  await db.topic.delete({ where: { id } });
}

export async function moveTopic(db: Db, viewer: Viewer | null, id: string, direction: "up" | "down") {
  await assertCourse(db, viewer, await courseOfTopic(db, id));
  const { subjectId } = await db.topic.findUniqueOrThrow({ where: { id }, select: { subjectId: true } });
  const siblings = await db.topic.findMany({ where: { subjectId }, select: { id: true, sortOrder: true } });
  return db.$transaction((tx) => reorder(siblings, id, direction, (tid, sortOrder) => tx.topic.update({ where: { id: tid }, data: { sortOrder } })));
}

// ---------------------------------------------------------------------------
// Lessons
// ---------------------------------------------------------------------------

export async function createLesson(db: Db, viewer: Viewer | null, topicId: string, title: string) {
  const v = await assertCourse(db, viewer, await courseOfTopic(db, topicId));
  const t = titleSchema.parse(title);
  const sortOrder = await nextOrder(await db.lesson.findMany({ where: { topicId }, select: { sortOrder: true } }));
  return db.lesson.create({ data: { topicId, title: t, sortOrder, status: "DRAFT", createdById: v.id }, select: { id: true } });
}

export const lessonUpdateSchema = z.object({
  title: titleSchema,
  description: z
    .string()
    .max(50_000, "Keep the notes under 50,000 characters.")
    .transform((v) => (v.trim() ? v : null)),
  isPreview: z.boolean(),
  durationMin: z
    .string()
    .trim()
    .transform((v) => (v ? Number(v) : null))
    .pipe(z.number().int("Use whole minutes.").min(1).max(600).nullable()),
});
export type LessonUpdate = z.input<typeof lessonUpdateSchema>;

export async function getLessonForStaff(db: Db, viewer: Viewer | null, lessonId: string) {
  await assertCourse(db, viewer, await courseOfLesson(db, lessonId));
  return db.lesson.findUniqueOrThrow({
    where: { id: lessonId },
    select: {
      id: true,
      title: true,
      description: true,
      status: true,
      isPreview: true,
      durationSec: true,
      publishedAt: true,
      topic: { select: { title: true, subject: { select: { title: true, course: { select: { id: true, title: true, slug: true, status: true } } } } } },
      resources: {
        orderBy: { sortOrder: "asc" },
        select: {
          id: true,
          type: true,
          title: true,
          url: true,
          videoProvider: true,
          videoId: true,
          file: { select: { id: true, originalName: true, sizeBytes: true, mimeType: true } },
        },
      },
      _count: { select: { progress: true } },
    },
  });
}

export async function updateLesson(db: Db, viewer: Viewer | null, lessonId: string, input: LessonUpdate) {
  await assertCourse(db, viewer, await courseOfLesson(db, lessonId));
  const d = lessonUpdateSchema.parse(input);
  await db.lesson.update({
    where: { id: lessonId },
    data: { title: d.title, description: d.description, isPreview: d.isPreview, durationSec: d.durationMin === null ? null : d.durationMin * 60 },
  });
}

export async function setLessonStatus(db: Db, viewer: Viewer | null, lessonId: string, status: "DRAFT" | "PUBLISHED" | "ARCHIVED") {
  const v = await assertCourse(db, viewer, await courseOfLesson(db, lessonId));
  await db.$transaction(async (tx: Tx) => {
    const before = await tx.lesson.findUniqueOrThrow({ where: { id: lessonId }, select: { status: true, publishedAt: true } });
    if (before.status === status) return;
    await tx.lesson.update({
      where: { id: lessonId },
      data: { status, ...(status === "PUBLISHED" && !before.publishedAt && { publishedAt: new Date() }) },
    });
    await tx.auditLog.create({
      data: { actorId: v.id, action: "lesson.status", entityType: "lesson", entityId: lessonId, before: { status: before.status }, after: { status } },
    });
  });
}

/**
 * Deletes a lesson only while it is a draft that no student has opened.
 * Published lessons are archived instead, so student progress is kept.
 */
export async function deleteLesson(db: Db, viewer: Viewer | null, lessonId: string) {
  const v = await assertCourse(db, viewer, await courseOfLesson(db, lessonId));
  const l = await db.lesson.findUniqueOrThrow({
    where: { id: lessonId },
    select: { status: true, title: true, _count: { select: { progress: true } }, resources: { select: { file: { select: { id: true, storageKey: true } } } } },
  });
  if (l.status !== "DRAFT" || l._count.progress > 0) throw new ContentError("Only unused draft lessons can be deleted. Archive it instead.");
  await db.$transaction(async (tx: Tx) => {
    await tx.lessonResource.deleteMany({ where: { lessonId } });
    await tx.fileObject.deleteMany({ where: { id: { in: l.resources.flatMap((r) => (r.file ? [r.file.id] : [])) } } });
    await tx.lesson.delete({ where: { id: lessonId } });
    await tx.auditLog.create({ data: { actorId: v.id, action: "lesson.delete", entityType: "lesson", entityId: lessonId, before: { title: l.title } } });
  });
  return { orphanedKeys: l.resources.flatMap((r) => (r.file ? [r.file.storageKey] : [])) };
}

export async function moveLesson(db: Db, viewer: Viewer | null, lessonId: string, direction: "up" | "down") {
  await assertCourse(db, viewer, await courseOfLesson(db, lessonId));
  const { topicId } = await db.lesson.findUniqueOrThrow({ where: { id: lessonId }, select: { topicId: true } });
  const siblings = await db.lesson.findMany({ where: { topicId }, select: { id: true, sortOrder: true } });
  return db.$transaction((tx) => reorder(siblings, lessonId, direction, (lid, sortOrder) => tx.lesson.update({ where: { id: lid }, data: { sortOrder } })));
}

// ---------------------------------------------------------------------------
// Resources (videos and links; files are in ./files.ts)
// ---------------------------------------------------------------------------

export async function addVideoResource(db: Db, viewer: Viewer | null, lessonId: string, input: { url: string; title?: string }) {
  await assertCourse(db, viewer, await courseOfLesson(db, lessonId));
  const parsed = parseVideoUrl(input.url);
  if (!parsed) throw new ContentError("Paste a YouTube or Vimeo video link, for example https://youtu.be/…");
  const title = input.title?.trim() ? titleSchema.parse(input.title) : "Lesson video";
  const sortOrder = await nextOrder(await db.lessonResource.findMany({ where: { lessonId }, select: { sortOrder: true } }));
  return db.lessonResource.create({
    data: { lessonId, type: "VIDEO", title, videoProvider: parsed.provider, videoId: parsed.id, sortOrder },
    select: { id: true },
  });
}

export async function addLinkResource(db: Db, viewer: Viewer | null, lessonId: string, input: { url: string; title: string }) {
  await assertCourse(db, viewer, await courseOfLesson(db, lessonId));
  const url = z.string().trim().url("Enter a full web address starting with https://").parse(input.url);
  if (!/^https?:\/\//i.test(url)) throw new ContentError("Only http and https links are allowed.");
  const sortOrder = await nextOrder(await db.lessonResource.findMany({ where: { lessonId }, select: { sortOrder: true } }));
  return db.lessonResource.create({
    data: { lessonId, type: "LINK", title: titleSchema.parse(input.title), url, sortOrder },
    select: { id: true },
  });
}

/** Removes a resource. Returns the storage key of a file that should now be deleted. */
export async function deleteResource(db: Db, viewer: Viewer | null, resourceId: string) {
  const r = await db.lessonResource.findUnique({ where: { id: resourceId }, select: { lessonId: true, fileId: true, file: { select: { storageKey: true } } } });
  if (!r) throw new NotFoundError("Resource not found.");
  await assertCourse(db, viewer, await courseOfLesson(db, r.lessonId));
  await db.$transaction(async (tx: Tx) => {
    await tx.lessonResource.delete({ where: { id: resourceId } });
    if (r.fileId) await tx.fileObject.delete({ where: { id: r.fileId } });
  });
  return { orphanedKey: r.file?.storageKey ?? null };
}

export async function moveResource(db: Db, viewer: Viewer | null, resourceId: string, direction: "up" | "down") {
  const r = await db.lessonResource.findUnique({ where: { id: resourceId }, select: { lessonId: true } });
  if (!r) throw new NotFoundError("Resource not found.");
  await assertCourse(db, viewer, await courseOfLesson(db, r.lessonId));
  const siblings = await db.lessonResource.findMany({ where: { lessonId: r.lessonId }, select: { id: true, sortOrder: true } });
  return db.$transaction((tx) => reorder(siblings, resourceId, direction, (id, sortOrder) => tx.lessonResource.update({ where: { id }, data: { sortOrder } })));
}

// ---------------------------------------------------------------------------
// Students in a course (for the teacher's progress view)
// ---------------------------------------------------------------------------

/**
 * Actively enrolled students with their progress. Teachers see only students
 * of courses they teach; no guardian or contact details are included.
 */
export async function listCourseStudents(db: Db, viewer: Viewer | null, courseId: string, now = new Date()) {
  await assertCourse(db, viewer, courseId);
  const enrolments = await db.enrolment.findMany({
    where: { courseId, status: "ACTIVE", startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
    orderBy: { student: { name: "asc" } },
    select: { student: { select: { id: true, name: true, studentProfile: { select: { studentCode: true } } } }, createdAt: true },
  });
  const lessonIds = (
    await db.lesson.findMany({ where: { status: "PUBLISHED", topic: { subject: { courseId } } }, select: { id: true } })
  ).map((l) => l.id);
  const progress = await db.lessonProgress.findMany({
    where: { lessonId: { in: lessonIds }, studentId: { in: enrolments.map((e) => e.student.id) } },
    select: { studentId: true, status: true, lastViewedAt: true },
  });
  return {
    totalLessons: lessonIds.length,
    students: enrolments.map((e) => {
      const mine = progress.filter((p) => p.studentId === e.student.id);
      const last = mine.reduce<Date | null>((m, p) => (!m || p.lastViewedAt > m ? p.lastViewedAt : m), null);
      return {
        id: e.student.id,
        name: e.student.name,
        studentCode: e.student.studentProfile?.studentCode ?? null,
        completed: mine.filter((p) => p.status === "COMPLETED").length,
        lastActive: last,
        enrolledAt: e.createdAt,
      };
    }),
  };
}
