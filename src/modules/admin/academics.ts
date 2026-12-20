import { z } from "zod";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { requirePermission, type Viewer } from "@/lib/auth/permissions";
import { AdminError, AdminNotFoundError } from "./errors";

/**
 * Grades, courses and teacher assignment. Requires `academics.manage`;
 * assigning teachers also requires `teachers.manage`. Every change that
 * affects what students can see is written to the audit log.
 */

type Db = PrismaClient;
type Tx = Prisma.TransactionClient;

const audit = (tx: Tx | Db, actorId: string, action: string, entityType: string, entityId: string, before?: object, after?: object) =>
  tx.auditLog.create({ data: { actorId, action, entityType, entityId, before: before ?? undefined, after: after ?? undefined } });

// ---------------------------------------------------------------------------
// Grades
// ---------------------------------------------------------------------------

export async function listGradesForAdmin(db: Db, viewer: Viewer | null) {
  requirePermission(viewer, "academics.manage");
  const grades = await db.grade.findMany({
    orderBy: [{ sortOrder: "asc" }, { level: "asc" }],
    select: { id: true, level: true, name: true, isActive: true, sortOrder: true, _count: { select: { courses: true, students: true } } },
  });
  return grades.map(({ _count, ...g }) => ({ ...g, courses: _count.courses, students: _count.students }));
}

const gradeSchema = z.object({
  level: z.coerce.number().int("Use a whole number.").min(1, "Use a level from 1 to 13.").max(13, "Use a level from 1 to 13."),
  name: z.string().trim().min(2, "Give the grade a name, e.g. “Grade 6”.").max(60),
});

export async function createGrade(db: Db, viewer: Viewer | null, input: { level: unknown; name: unknown }) {
  requirePermission(viewer, "academics.manage");
  const d = gradeSchema.parse(input);
  if (await db.grade.findUnique({ where: { level: d.level }, select: { id: true } })) throw new AdminError(`Level ${d.level} already exists.`);
  return db.$transaction(async (tx) => {
    const g = await tx.grade.create({ data: { level: d.level, name: d.name, sortOrder: d.level }, select: { id: true } });
    await audit(tx, viewer.id, "grade.create", "grade", g.id, undefined, d);
    return g;
  });
}

export async function updateGrade(db: Db, viewer: Viewer | null, id: string, input: { name: unknown; isActive: boolean }) {
  requirePermission(viewer, "academics.manage");
  const name = gradeSchema.shape.name.parse(input.name);
  const before = await db.grade.findUnique({ where: { id }, select: { name: true, isActive: true } });
  if (!before) throw new AdminNotFoundError("Grade not found.");
  await db.$transaction(async (tx) => {
    await tx.grade.update({ where: { id }, data: { name, isActive: input.isActive } });
    await audit(tx, viewer.id, "grade.update", "grade", id, before, { name, isActive: input.isActive });
  });
}

// ---------------------------------------------------------------------------
// Courses
// ---------------------------------------------------------------------------

export function slugify(title: string) {
  return title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use ${max} characters or fewer.`)
    .transform((s) => (s === "" ? null : s));

export const courseSchema = z.object({
  title: z.string().trim().min(3, "Give the course a title of at least 3 characters.").max(160),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .max(80)
    .refine((s) => s === "" || /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s), "Use lowercase letters, numbers and dashes only."),
  gradeId: z.string().uuid("Choose a grade."),
  medium: z.enum(["SINHALA", "ENGLISH"], { message: "Choose a medium." }),
  summary: optionalText(300),
  description: optionalText(5000),
  isFree: z.boolean(),
});
export type CourseInput = z.input<typeof courseSchema>;

export async function listCoursesForAdmin(db: Db, viewer: Viewer | null) {
  requirePermission(viewer, "academics.manage");
  const courses = await db.course.findMany({
    orderBy: [{ grade: { level: "asc" } }, { medium: "asc" }, { sortOrder: "asc" }, { title: "asc" }],
    select: {
      id: true,
      slug: true,
      title: true,
      status: true,
      medium: true,
      isFree: true,
      grade: { select: { name: true } },
      teachers: { select: { teacher: { select: { name: true } } } },
      _count: { select: { enrolments: { where: { status: "ACTIVE" } } } },
    },
  });
  return courses.map(({ _count, teachers, ...c }) => ({ ...c, activeStudents: _count.enrolments, teachers: teachers.map((t) => t.teacher.name) }));
}

export async function getCourseForAdmin(db: Db, viewer: Viewer | null, id: string) {
  requirePermission(viewer, "academics.manage");
  const c = await db.course.findUnique({
    where: { id },
    select: {
      id: true,
      slug: true,
      title: true,
      summary: true,
      description: true,
      status: true,
      medium: true,
      isFree: true,
      gradeId: true,
      publishedAt: true,
      grade: { select: { name: true } },
      teachers: {
        orderBy: { assignedAt: "asc" },
        select: { role: true, assignedAt: true, teacher: { select: { id: true, name: true, email: true, status: true } } },
      },
      plans: { orderBy: { createdAt: "asc" }, select: { id: true, name: true, amountMinor: true, currency: true, interval: true, intervalCount: true, isActive: true } },
      _count: { select: { subjects: true, enrolments: true } },
    },
  });
  if (!c) throw new AdminNotFoundError("Course not found.");
  const [lessons, byStatus] = await Promise.all([
    db.lesson.groupBy({ by: ["status"], where: { topic: { subject: { courseId: id } } }, _count: true }),
    db.enrolment.groupBy({ by: ["status"], where: { courseId: id }, _count: true }),
  ]);
  return {
    ...c,
    lessonCounts: Object.fromEntries(lessons.map((l) => [l.status, l._count])) as Partial<Record<"DRAFT" | "PUBLISHED" | "ARCHIVED", number>>,
    enrolmentCounts: Object.fromEntries(byStatus.map((e) => [e.status, e._count])) as Partial<Record<string, number>>,
  };
}

export async function uniqueSlug(db: Db | Tx, wanted: string, exceptId?: string) {
  const base = wanted || "course";
  for (let i = 0; i < 50; i++) {
    const slug = i === 0 ? base : `${base.slice(0, 76)}-${i + 1}`;
    const clash = await db.course.findUnique({ where: { slug }, select: { id: true } });
    if (!clash || clash.id === exceptId) return slug;
  }
  throw new AdminError("Choose a different web address for this course.");
}

export async function createCourse(db: Db, viewer: Viewer | null, input: CourseInput) {
  requirePermission(viewer, "academics.manage");
  const d = courseSchema.parse(input);
  if (!(await db.grade.findUnique({ where: { id: d.gradeId }, select: { id: true } }))) throw new AdminError("Choose a grade.");
  return db.$transaction(async (tx) => {
    const slug = d.slug ? d.slug : await uniqueSlug(tx, slugify(d.title));
    if (d.slug && (await tx.course.findUnique({ where: { slug }, select: { id: true } }))) throw new AdminError("Another course already uses that web address.");
    const c = await tx.course.create({ data: { ...d, slug, status: "DRAFT" }, select: { id: true, slug: true } });
    await audit(tx, viewer.id, "course.create", "course", c.id, undefined, { title: d.title, slug });
    return c;
  });
}

export async function updateCourse(db: Db, viewer: Viewer | null, id: string, input: CourseInput) {
  requirePermission(viewer, "academics.manage");
  const d = courseSchema.parse(input);
  const before = await db.course.findUnique({ where: { id }, select: { title: true, slug: true, gradeId: true, medium: true, isFree: true } });
  if (!before) throw new AdminNotFoundError("Course not found.");
  const slug = d.slug || before.slug;
  if (slug !== before.slug && (await db.course.findUnique({ where: { slug }, select: { id: true } }))) {
    throw new AdminError("Another course already uses that web address.");
  }
  await db.$transaction(async (tx) => {
    await tx.course.update({ where: { id }, data: { ...d, slug } });
    await audit(tx, viewer.id, "course.update", "course", id, before, { title: d.title, slug, gradeId: d.gradeId, medium: d.medium, isFree: d.isFree });
  });
}

export async function setCourseStatus(db: Db, viewer: Viewer | null, id: string, status: "DRAFT" | "PUBLISHED" | "ARCHIVED") {
  requirePermission(viewer, "academics.manage");
  await db.$transaction(async (tx) => {
    const before = await tx.course.findUnique({ where: { id }, select: { status: true, publishedAt: true } });
    if (!before) throw new AdminNotFoundError("Course not found.");
    if (before.status === status) return;
    await tx.course.update({ where: { id }, data: { status, ...(status === "PUBLISHED" && !before.publishedAt && { publishedAt: new Date() }) } });
    await audit(tx, viewer.id, "course.status", "course", id, { status: before.status }, { status });
  });
}

/** Only an empty draft (no subjects, no enrolments, no plans) can be deleted. */
export async function deleteCourse(db: Db, viewer: Viewer | null, id: string) {
  requirePermission(viewer, "academics.manage");
  const c = await db.course.findUnique({
    where: { id },
    select: { status: true, title: true, _count: { select: { subjects: true, enrolments: true, plans: true } } },
  });
  if (!c) throw new AdminNotFoundError("Course not found.");
  if (c.status !== "DRAFT" || c._count.subjects + c._count.enrolments + c._count.plans > 0) {
    throw new AdminError("Only an empty draft course can be deleted. Archive it instead.");
  }
  await db.$transaction(async (tx) => {
    await tx.courseTeacher.deleteMany({ where: { courseId: id } });
    await tx.course.delete({ where: { id } });
    await audit(tx, viewer.id, "course.delete", "course", id, { title: c.title });
  });
}

// ---------------------------------------------------------------------------
// Teacher assignment
// ---------------------------------------------------------------------------

/** Active teachers, for the "assign a teacher" picker. */
export async function listAssignableTeachers(db: Db, viewer: Viewer | null) {
  requirePermission(viewer, "teachers.manage");
  return db.user.findMany({
    where: { status: "ACTIVE", roles: { some: { role: "TEACHER" } } },
    orderBy: { name: "asc" },
    select: { id: true, name: true, email: true },
  });
}

export async function assignTeacher(db: Db, viewer: Viewer | null, courseId: string, teacherId: string, role: "LEAD" | "ASSISTANT") {
  requirePermission(viewer, "academics.manage");
  requirePermission(viewer, "teachers.manage");
  const teacher = await db.user.findUnique({ where: { id: teacherId }, select: { status: true, roles: { select: { role: true } } } });
  if (!teacher || teacher.status !== "ACTIVE" || !teacher.roles.some((r) => r.role === "TEACHER")) {
    throw new AdminError("Only active accounts with the Teacher role can be assigned.");
  }
  if (!(await db.course.findUnique({ where: { id: courseId }, select: { id: true } }))) throw new AdminNotFoundError("Course not found.");
  await db.$transaction(async (tx) => {
    await tx.courseTeacher.upsert({
      where: { courseId_teacherId: { courseId, teacherId } },
      update: { role },
      create: { courseId, teacherId, role },
    });
    await audit(tx, viewer.id, "course.teacher.assign", "course", courseId, undefined, { teacherId, role });
  });
}

export async function removeTeacher(db: Db, viewer: Viewer | null, courseId: string, teacherId: string) {
  requirePermission(viewer, "academics.manage");
  requirePermission(viewer, "teachers.manage");
  await db.$transaction(async (tx) => {
    const r = await tx.courseTeacher.deleteMany({ where: { courseId, teacherId } });
    if (r.count > 0) await audit(tx, viewer.id, "course.teacher.remove", "course", courseId, { teacherId });
  });
}
