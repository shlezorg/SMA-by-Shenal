/**
 * Development seed. Creates a small, clearly labelled sample data set so the
 * portals can be built and tested locally.
 *
 * It refuses to run in production: real grades, courses, prices and people
 * are entered by academy admins through the admin portal, never seeded.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

if (process.env.NODE_ENV === "production") {
  console.error("Refusing to seed: NODE_ENV is production.");
  process.exit(1);
}

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

async function main() {
  // Dev sample grades. The academy teaches Grade 6 to Grade 11; real grades are entered by admins.
  for (const level of [6, 7, 8, 9, 10, 11]) {
    await db.grade.upsert({
      where: { level },
      update: {},
      create: { level, name: `Grade ${level}`, sortOrder: level },
    });
  }
  const g6 = await db.grade.findUniqueOrThrow({ where: { level: 6 } });

  const course = await db.course.upsert({
    where: { slug: "dev-sample-grade-6-sinhala" },
    update: {},
    create: {
      slug: "dev-sample-grade-6-sinhala",
      title: "[DEV SAMPLE] Grade 6 Mathematics (Sinhala medium)",
      gradeId: g6.id,
      medium: "SINHALA",
      status: "PUBLISHED",
    },
  });

  if ((await db.subject.count({ where: { courseId: course.id } })) === 0) {
    const subject = await db.subject.create({ data: { courseId: course.id, title: "[DEV SAMPLE] Number" } });
    const topic = await db.topic.create({ data: { subjectId: subject.id, title: "[DEV SAMPLE] Fractions" } });
    await db.lesson.create({
      data: {
        topicId: topic.id,
        title: "[DEV SAMPLE] Adding fractions",
        description: "Add $\\frac{1}{4} + \\frac{2}{4}$.",
        status: "PUBLISHED",
        isPreview: true,
      },
    });
    await db.lesson.create({
      data: {
        topicId: topic.id,
        title: "[DEV SAMPLE] Fractions with different denominators",
        description: [
          "To add fractions with **different denominators**, rewrite them with a common denominator first.",
          "",
          "$$",
          "\\frac{1}{2} + \\frac{1}{3} = \\frac{3}{6} + \\frac{2}{6} = \\frac{5}{6}",
          "$$",
          "",
          "1. Find the least common multiple of the denominators.",
          "2. Convert each fraction.",
          "3. Add the numerators.",
        ].join("\n"),
        status: "PUBLISHED",
        sortOrder: 1,
      },
    });
    const q = await db.question.create({
      data: {
        type: "NUMERIC",
        stem: "What is $\\frac{1}{4} + \\frac{2}{4}$?",
        explanation: "Same denominator, so add the numerators: $\\frac{3}{4}$.",
        answerSpec: { value: "3/4", tolerance: 0 },
        gradeId: g6.id,
        topicId: topic.id,
        status: "PUBLISHED",
      },
    });
    console.log(`Created sample course, lesson and question ${q.id}`);
  }

  // Sample fee plan and live class so the public Fees and Timetable pages
  // can be checked locally. Real fees are entered by admins.
  await db.plan.upsert({
    where: { code: "DEV-SAMPLE-G6-SI-MONTHLY" },
    update: {},
    create: {
      code: "DEV-SAMPLE-G6-SI-MONTHLY",
      name: "[DEV SAMPLE] Grade 6 monthly",
      courseId: course.id,
      gradeId: g6.id,
      medium: "SINHALA",
      amountMinor: 100000,
      currency: "LKR",
      interval: "MONTH",
    },
  });
  if ((await db.liveClass.count({ where: { courseId: course.id, startsAt: { gt: new Date() } } })) === 0) {
    const start = new Date(Date.now() + 2 * 86_400_000);
    start.setUTCHours(13, 30, 0, 0); // 7:00 PM Sri Lanka time
    await db.liveClass.create({
      data: {
        courseId: course.id,
        title: "[DEV SAMPLE] Fractions revision",
        startsAt: start,
        endsAt: new Date(start.getTime() + 90 * 60_000),
        provider: "MANUAL_LINK",
      },
    });
  }

  // Sample accounts for local role testing. No passwords are set here;
  // sign-in arrives with the authentication stage.
  const people = [
    ["dev-superadmin@example.test", "Dev Super Admin", "SUPER_ADMIN"],
    ["dev-admin@example.test", "Dev Academy Admin", "ACADEMY_ADMIN"],
    ["dev-teacher@example.test", "Dev Teacher", "TEACHER"],
    ["dev-student@example.test", "Dev Student", "STUDENT"],
    ["dev-parent@example.test", "Dev Parent", "PARENT"],
  ] as const;
  for (const [email, name, role] of people) {
    await db.user.upsert({
      where: { email },
      update: {},
      create: { email, name, status: "ACTIVE", emailVerified: true, roles: { create: { role } } },
    });
  }
  console.log("Development seed complete.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
