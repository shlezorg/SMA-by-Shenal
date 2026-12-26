import type { PrismaClient } from "@/generated/prisma/client";
import { ForbiddenError, requirePermission, type Viewer } from "@/lib/auth/permissions";
import { activeEnrolmentWhere, canViewLesson } from "@/lib/auth/scope";
import { percent } from "./enrolment";
import { safeExternalUrl, videoEmbedUrl } from "./video";

type Db = PrismaClient;

export class NotFoundError extends Error {
  readonly status = 404;
}

/**
 * A course as the student sees it: the outline of published lessons with the
 * student's own progress and bookmarks, and whether they can open each lesson.
 */
export async function getStudentCourse(db: Db, viewer: Viewer | null, slug: string, now = new Date()) {
  requirePermission(viewer, "learn.access");
  const course = await db.course.findFirst({
    where: { slug, status: "PUBLISHED", grade: { isActive: true } },
    select: {
      id: true,
      slug: true,
      title: true,
      summary: true,
      description: true,
      medium: true,
      isFree: true,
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
                where: { status: "PUBLISHED" },
                orderBy: { sortOrder: "asc" },
                select: {
                  id: true,
                  title: true,
                  isPreview: true,
                  durationSec: true,
                  progress: { where: { studentId: viewer.id }, select: { status: true } },
                  bookmarks: { where: { studentId: viewer.id }, select: { lessonId: true } },
                },
              },
            },
          },
        },
      },
    },
  });
  if (!course) throw new NotFoundError("Course not found.");

  const enrolment = await db.enrolment.findUnique({
    where: { studentId_courseId: { studentId: viewer.id, courseId: course.id } },
    select: { status: true, endsAt: true },
  });
  const enrolled = !!(await db.enrolment.findFirst({
    where: { ...activeEnrolmentWhere(viewer.id, now), courseId: course.id },
    select: { id: true },
  }));

  let total = 0;
  let done = 0;
  let nextLessonId: string | null = null;
  const subjects = course.subjects.map((s) => ({
    ...s,
    topics: s.topics.map((t) => ({
      ...t,
      lessons: t.lessons.map((l) => {
        const status = l.progress[0]?.status ?? "NOT_STARTED";
        total += 1;
        if (status === "COMPLETED") done += 1;
        const canOpen = enrolled || l.isPreview;
        if (!nextLessonId && canOpen && status !== "COMPLETED") nextLessonId = l.id;
        return { id: l.id, title: l.title, isPreview: l.isPreview, durationSec: l.durationSec, status, bookmarked: l.bookmarks.length > 0, canOpen };
      }),
    })),
  }));

  return {
    ...course,
    subjects,
    enrolmentStatus: enrolment?.status ?? null,
    enrolmentEndsAt: enrolment?.endsAt ?? null,
    enrolled,
    totalLessons: total,
    completedLessons: done,
    percent: percent(done, total),
    nextLessonId,
  };
}

/** Flat, ordered list of a course's published lesson IDs (for previous/next). */
async function courseLessonOrder(db: Db, courseId: string) {
  const subjects = await db.subject.findMany({
    where: { courseId },
    orderBy: { sortOrder: "asc" },
    select: {
      topics: {
        orderBy: { sortOrder: "asc" },
        select: { lessons: { where: { status: "PUBLISHED" }, orderBy: { sortOrder: "asc" }, select: { id: true, title: true } } },
      },
    },
  });
  return subjects.flatMap((s) => s.topics.flatMap((t) => t.lessons));
}

/**
 * A lesson for the student, after the server-side access check. Resources are
 * reduced to what can be shown safely: validated video embeds and http(s)
 * links, and files (served only through the permission-checked /api/files route).
 */
export async function getStudentLesson(db: Db, viewer: Viewer | null, lessonId: string, now = new Date()) {
  requirePermission(viewer, "learn.access");
  if (!(await canViewLesson(db, viewer, lessonId, now))) throw new ForbiddenError("You do not have access to this lesson.");

  const lesson = await db.lesson.findUnique({
    where: { id: lessonId },
    select: {
      id: true,
      title: true,
      description: true,
      isPreview: true,
      durationSec: true,
      topic: {
        select: {
          title: true,
          subject: { select: { title: true, course: { select: { id: true, slug: true, title: true } } } },
        },
      },
      resources: {
        orderBy: { sortOrder: "asc" },
        select: {
          id: true,
          type: true,
          title: true,
          url: true,
          videoProvider: true,
          videoId: true,
          durationSec: true,
          file: { select: { id: true, sizeBytes: true, mimeType: true } },
        },
      },
      progress: { where: { studentId: viewer.id }, select: { status: true, completedAt: true } },
      bookmarks: { where: { studentId: viewer.id }, select: { note: true } },
    },
  });
  if (!lesson) throw new NotFoundError("Lesson not found.");

  const course = lesson.topic.subject.course;
  const order = await courseLessonOrder(db, course.id);
  const idx = order.findIndex((l) => l.id === lessonId);

  const videos = lesson.resources
    .filter((r) => r.type === "VIDEO")
    .map((r) => ({ id: r.id, title: r.title, embedUrl: videoEmbedUrl(r.videoProvider, r.videoId) }))
    .filter((r): r is { id: string; title: string; embedUrl: string } => !!r.embedUrl);
  const links = lesson.resources
    .filter((r) => r.type === "LINK")
    .map((r) => ({ id: r.id, title: r.title, url: safeExternalUrl(r.url) }))
    .filter((r): r is { id: string; title: string; url: string } => !!r.url);

  const files = lesson.resources
    .filter((r) => (r.type === "PDF" || r.type === "IMAGE" || r.type === "DOCUMENT") && r.file)
    .map((r) => ({ id: r.id, fileId: r.file!.id, title: r.title, type: r.type, sizeBytes: r.file!.sizeBytes }));

  return {
    id: lesson.id,
    title: lesson.title,
    description: lesson.description,
    files,
    isPreview: lesson.isPreview,
    durationSec: lesson.durationSec,
    subjectTitle: lesson.topic.subject.title,
    topicTitle: lesson.topic.title,
    course,
    videos,
    links,
    status: lesson.progress[0]?.status ?? "NOT_STARTED",
    completedAt: lesson.progress[0]?.completedAt ?? null,
    bookmarked: lesson.bookmarks.length > 0,
    previous: idx > 0 ? order[idx - 1]! : null,
    next: idx >= 0 && idx < order.length - 1 ? order[idx + 1]! : null,
    position: idx + 1,
    count: order.length,
  };
}

/** Records that the student opened a lesson (resume point and activity log). */
export async function recordLessonView(db: Db, viewer: Viewer | null, lessonId: string, now = new Date()) {
  requirePermission(viewer, "learn.access");
  if (!(await canViewLesson(db, viewer, lessonId, now))) throw new ForbiddenError();
  await db.$transaction([
    db.lessonProgress.upsert({
      where: { studentId_lessonId: { studentId: viewer.id, lessonId } },
      create: { studentId: viewer.id, lessonId, status: "IN_PROGRESS", lastViewedAt: now },
      update: { lastViewedAt: now },
    }),
    db.activityEvent.create({ data: { userId: viewer.id, type: "LESSON_VIEWED", refType: "lesson", refId: lessonId } }),
  ]);
}

/** Marks a lesson complete, or back to in progress. */
export async function setLessonCompleted(db: Db, viewer: Viewer | null, lessonId: string, completed: boolean, now = new Date()) {
  requirePermission(viewer, "learn.access");
  if (!(await canViewLesson(db, viewer, lessonId, now))) throw new ForbiddenError();
  const data = completed
    ? { status: "COMPLETED" as const, percent: 100, completedAt: now, lastViewedAt: now }
    : { status: "IN_PROGRESS" as const, percent: 0, completedAt: null, lastViewedAt: now };
  await db.lessonProgress.upsert({
    where: { studentId_lessonId: { studentId: viewer.id, lessonId } },
    create: { studentId: viewer.id, lessonId, ...data },
    update: data,
  });
  if (completed) {
    await db.activityEvent.create({ data: { userId: viewer.id, type: "LESSON_COMPLETED", refType: "lesson", refId: lessonId } });
  }
}

export async function setBookmark(db: Db, viewer: Viewer | null, lessonId: string, on: boolean, now = new Date()) {
  requirePermission(viewer, "learn.access");
  if (!(await canViewLesson(db, viewer, lessonId, now))) throw new ForbiddenError();
  if (on) {
    await db.bookmark.upsert({
      where: { studentId_lessonId: { studentId: viewer.id, lessonId } },
      create: { studentId: viewer.id, lessonId },
      update: {},
    });
  } else {
    await db.bookmark.deleteMany({ where: { studentId: viewer.id, lessonId } });
  }
}

/** Bookmarked lessons the student can still open, newest first. */
export async function listBookmarks(db: Db, viewer: Viewer | null, now = new Date()) {
  requirePermission(viewer, "learn.access");
  const rows = await db.bookmark.findMany({
    where: { studentId: viewer.id, lesson: { status: "PUBLISHED", topic: { subject: { course: { status: "PUBLISHED" } } } } },
    orderBy: { createdAt: "desc" },
    select: {
      createdAt: true,
      lesson: {
        select: {
          id: true,
          title: true,
          isPreview: true,
          topic: { select: { title: true, subject: { select: { course: { select: { id: true, title: true, slug: true } } } } } },
        },
      },
    },
  });
  const courseIds = [...new Set(rows.map((r) => r.lesson.topic.subject.course.id))];
  const active = new Set(
    (
      await db.enrolment.findMany({
        where: { ...activeEnrolmentWhere(viewer.id, now), courseId: { in: courseIds } },
        select: { courseId: true },
      })
    ).map((e) => e.courseId),
  );
  return rows
    .filter((r) => r.lesson.isPreview || active.has(r.lesson.topic.subject.course.id))
    .map((r) => ({
      lessonId: r.lesson.id,
      title: r.lesson.title,
      topicTitle: r.lesson.topic.title,
      course: r.lesson.topic.subject.course,
      createdAt: r.createdAt,
    }));
}

/** The most recently opened, unfinished lesson in a course the student can still access. */
export async function continueLearning(db: Db, viewer: Viewer | null, now = new Date()) {
  requirePermission(viewer, "learn.access");
  const row = await db.lessonProgress.findFirst({
    where: {
      studentId: viewer.id,
      status: "IN_PROGRESS",
      lesson: {
        status: "PUBLISHED",
        topic: {
          subject: {
            course: { status: "PUBLISHED", enrolments: { some: activeEnrolmentWhere(viewer.id, now) } },
          },
        },
      },
    },
    orderBy: { lastViewedAt: "desc" },
    select: {
      lastViewedAt: true,
      lesson: { select: { id: true, title: true, topic: { select: { subject: { select: { course: { select: { title: true } } } } } } } },
    },
  });
  if (!row) return null;
  return { lessonId: row.lesson.id, title: row.lesson.title, courseTitle: row.lesson.topic.subject.course.title, lastViewedAt: row.lastViewedAt };
}
