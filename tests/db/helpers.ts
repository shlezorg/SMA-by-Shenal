import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

export function testDb() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("TEST_DATABASE_URL is not set");
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
}

/** Empties every application table (the audit-log triggers are bypassed with TRUNCATE). */
export async function resetDb(db: PrismaClient) {
  const rows = await db.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (rows.length === 0) return;
  const list = rows.map((r) => `"public"."${r.tablename}"`).join(", ");
  await db.$executeRawUnsafe(`TRUNCATE ${list} RESTART IDENTITY CASCADE`);
}

let counter = 0;
export function uniq(prefix: string) {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter}`;
}

export async function makeUser(
  db: PrismaClient,
  roles: ("SUPER_ADMIN" | "ACADEMY_ADMIN" | "TEACHER" | "STUDENT" | "PARENT")[],
  status: "ACTIVE" | "PENDING" | "SUSPENDED" = "ACTIVE",
) {
  const user = await db.user.create({
    data: {
      name: uniq("user"),
      email: `${uniq("u")}@example.test`,
      status,
      roles: { create: roles.map((role) => ({ role })) },
    },
  });
  return { id: user.id, status: user.status, roles };
}

/** Grade → Course → Subject → Topic → Lesson, all published unless told otherwise. */
export async function makeCourseWithLesson(
  db: PrismaClient,
  opts: { coursePublished?: boolean; lessonPublished?: boolean; isPreview?: boolean } = {},
) {
  const level = 5 + (counter % 8);
  const grade = await db.grade.upsert({
    where: { level },
    update: {},
    create: { level, name: `Grade ${level}` },
  });
  const course = await db.course.create({
    data: {
      slug: uniq("course"),
      title: "Test course",
      gradeId: grade.id,
      medium: "SINHALA",
      status: opts.coursePublished === false ? "DRAFT" : "PUBLISHED",
    },
  });
  const subject = await db.subject.create({ data: { courseId: course.id, title: "Algebra" } });
  const topic = await db.topic.create({ data: { subjectId: subject.id, title: "Linear equations" } });
  const lesson = await db.lesson.create({
    data: {
      topicId: topic.id,
      title: "Solving for x",
      status: opts.lessonPublished === false ? "DRAFT" : "PUBLISHED",
      isPreview: opts.isPreview ?? false,
    },
  });
  return { grade, course, subject, topic, lesson };
}
