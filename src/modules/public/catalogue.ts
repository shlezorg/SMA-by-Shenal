import type { PrismaClient } from "@/generated/prisma/client";
import type { BillingInterval, Medium } from "@/generated/prisma/enums";

/**
 * Read-only queries behind the public website. Everything here is visible to
 * anonymous visitors, so each query selects explicit public fields only:
 * no student data, no teacher contact details, and never a live-class join
 * link or passcode.
 */

type Db = Pick<PrismaClient, "grade" | "course" | "plan" | "liveClass">;

export const MEDIUM_LABEL: Record<Medium, string> = { SINHALA: "Sinhala medium", ENGLISH: "English medium" };

export function parseMedium(value: unknown): Medium | undefined {
  if (typeof value !== "string") return undefined;
  const v = value.toUpperCase();
  return v === "SINHALA" || v === "ENGLISH" ? v : undefined;
}

export function parseGradeLevel(value: unknown): number | undefined {
  if (typeof value !== "string" || !/^\d{1,2}$/.test(value)) return undefined;
  return Number(value);
}

const publishedCourse = { status: "PUBLISHED" as const, grade: { isActive: true } };

/** Active grades, with how many published courses each has. */
export async function listActiveGrades(db: Db) {
  const grades = await db.grade.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { level: "asc" }],
    select: { id: true, level: true, name: true, _count: { select: { courses: { where: { status: "PUBLISHED" } } } } },
  });
  return grades.map((g) => ({ id: g.id, level: g.level, name: g.name, courseCount: g._count.courses }));
}

export async function listPublishedCourses(db: Db, filter: { gradeLevel?: number; medium?: Medium } = {}) {
  return db.course.findMany({
    where: {
      ...publishedCourse,
      ...(filter.gradeLevel !== undefined && { grade: { isActive: true, level: filter.gradeLevel } }),
      ...(filter.medium && { medium: filter.medium }),
    },
    orderBy: [{ grade: { level: "asc" } }, { sortOrder: "asc" }, { title: "asc" }],
    select: {
      id: true,
      slug: true,
      title: true,
      summary: true,
      medium: true,
      isFree: true,
      grade: { select: { level: true, name: true } },
    },
  });
}

/**
 * A published course with its outline. Lesson titles are public (they are the
 * syllabus); lesson content is not. Only published lessons are counted.
 */
export async function getPublishedCourse(db: Db, slug: string) {
  return db.course.findFirst({
    where: { slug, ...publishedCourse },
    select: {
      id: true,
      slug: true,
      title: true,
      summary: true,
      description: true,
      medium: true,
      isFree: true,
      grade: { select: { level: true, name: true } },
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
                select: { id: true, title: true, isPreview: true, durationSec: true },
              },
            },
          },
        },
      },
    },
  });
}

export interface PublicPlan {
  id: string;
  name: string;
  description: string | null;
  amountMinor: number;
  currency: string;
  interval: BillingInterval;
  intervalCount: number;
  trialDays: number;
  medium: Medium | null;
  grade: { level: number; name: string } | null;
  course: { slug: string; title: string } | null;
}

/** Active fee plans. A plan tied to an unpublished course is not shown. */
export async function listActivePlans(db: Db, filter: { courseId?: string } = {}): Promise<PublicPlan[]> {
  return db.plan.findMany({
    where: {
      isActive: true,
      OR: [{ courseId: null }, { course: publishedCourse }],
      ...(filter.courseId && { courseId: filter.courseId }),
    },
    orderBy: [{ grade: { level: "asc" } }, { amountMinor: "asc" }],
    select: {
      id: true,
      name: true,
      description: true,
      amountMinor: true,
      currency: true,
      interval: true,
      intervalCount: true,
      trialDays: true,
      medium: true,
      grade: { select: { level: true, name: true } },
      course: { select: { slug: true, title: true } },
    },
  });
}

/** Scheduled or live classes of published courses in the next `days` days. */
export async function listUpcomingClasses(db: Db, now: Date, days = 14) {
  const until = new Date(now.getTime() + days * 86_400_000);
  return db.liveClass.findMany({
    where: {
      status: { in: ["SCHEDULED", "LIVE"] },
      endsAt: { gt: now },
      startsAt: { lt: until },
      course: publishedCourse,
    },
    orderBy: { startsAt: "asc" },
    take: 200,
    select: {
      id: true,
      title: true,
      startsAt: true,
      endsAt: true,
      status: true,
      course: { select: { slug: true, title: true, medium: true, grade: { select: { name: true, level: true } } } },
    },
  });
}

/** Published course slugs for the sitemap. */
export async function listPublishedCourseSlugs(db: Db) {
  return db.course.findMany({ where: publishedCourse, select: { slug: true, updatedAt: true } });
}
