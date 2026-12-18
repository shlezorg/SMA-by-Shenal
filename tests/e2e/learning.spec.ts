import { expect, test, type Page } from "@playwright/test";
import pg from "pg";

const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
const sql = (text: string, params: unknown[] = []) => pool.query(text, params);

test.afterAll(() => pool.end());

/** A published grade-8 course with two lessons; `free` controls the price. */
async function makeCourse(tag: string, free: boolean) {
  const g = await sql(
    `INSERT INTO grades (id, level, name, "isActive", "sortOrder", "createdAt", "updatedAt")
     VALUES (gen_random_uuid(), 8, 'Grade 8', true, 8, now(), now())
     ON CONFLICT (level) DO UPDATE SET "isActive" = true RETURNING id`,
  );
  const slug = `e2e-${tag}`;
  const c = await sql(
    `INSERT INTO courses (id, slug, title, "gradeId", medium, status, "isFree", "sortOrder", "createdAt", "updatedAt")
     VALUES (gen_random_uuid(), $1, $2, $3, 'SINHALA', 'PUBLISHED', $4, 0, now(), now()) RETURNING id`,
    [slug, `E2E ${free ? "free" : "paid"} course ${tag}`, g.rows[0].id, free],
  );
  const s = await sql(`INSERT INTO subjects (id, "courseId", title, "sortOrder", "createdAt", "updatedAt") VALUES (gen_random_uuid(), $1, 'Algebra', 0, now(), now()) RETURNING id`, [c.rows[0].id]);
  const t = await sql(`INSERT INTO topics (id, "subjectId", title, "sortOrder", "createdAt", "updatedAt") VALUES (gen_random_uuid(), $1, 'Equations', 0, now(), now()) RETURNING id`, [s.rows[0].id]);
  for (const [i, title, body] of [
    [0, "Balancing equations", "Solve $2x + 3 = 7$ by subtracting $3$ from both sides."],
    [1, "Checking answers", "Substitute $x = 2$ back in."],
  ] as const) {
    await sql(
      `INSERT INTO lessons (id, "topicId", title, description, status, "isPreview", "sortOrder", "createdAt", "updatedAt")
       VALUES (gen_random_uuid(), $1, $2, $3, 'PUBLISHED', false, $4, now(), now())`,
      [t.rows[0].id, title, body, i],
    );
  }
  return { slug, id: c.rows[0].id as string };
}

async function activeStudent(page: Page, email: string) {
  await page.goto("/register");
  await page.getByLabel("Full name").fill("E2E Learner");
  await page.getByLabel("Grade").selectOption({ label: "Grade 8" });
  await page.getByLabel("Medium").selectOption("SINHALA");
  await page.getByRole("group", { name: "Parent or guardian" }).getByLabel("Name").fill("E2E Guardian");
  await page.getByLabel("Phone or WhatsApp").fill("077 123 4567");
  await page.getByLabel("Email for logging in").fill(email);
  await page.getByLabel(/^Password/).fill("e2e password 1");
  await page.getByLabel("Confirm password").fill("e2e password 1");
  await page.getByLabel(/I am the student's parent or guardian/).check();
  await page.getByLabel(/I accept the terms/).check();
  await page.getByRole("button", { name: "Register" }).click();
  await expect(page).toHaveURL(/\/account\?registered=1/);
  const u = await sql(`UPDATE users SET status = 'ACTIVE' WHERE email = $1 RETURNING id`, [email]);
  return u.rows[0].id as string;
}

test.beforeAll(async () => {
  await sql("DELETE FROM rate_limits");
});

test("student joins a free course, studies a lesson, bookmarks it and sees progress", async ({ page }, info) => {
  const tag = `${info.project.name}-${Date.now()}`;
  const course = await makeCourse(`free-${tag}`, true);
  await activeStudent(page, `learner-${tag}@example.test`);

  await page.goto("/student/courses");
  await page.getByRole("link", { name: "Show all grades" }).click();
  const card = page.getByRole("listitem").filter({ hasText: `E2E free course free-${tag}` });
  await card.getByRole("link", { name: "View course" }).click();
  await page.getByRole("button", { name: "Join this free course" }).click();
  await expect(page.getByText("You’re in. Start with the first lesson below.")).toBeVisible();

  await page.getByRole("link", { name: "Start the first lesson" }).click();
  await expect(page.getByRole("heading", { name: "Balancing equations" })).toBeVisible();
  await expect(page.locator(".katex").first()).toBeVisible();

  await page.getByRole("button", { name: "Bookmark" }).click();
  await expect(page.getByRole("button", { name: "Bookmarked" })).toBeVisible();

  await page.getByRole("button", { name: "Mark complete and continue" }).click();
  await expect(page.getByRole("heading", { name: "Checking answers" })).toBeVisible();

  await page.goto("/student");
  await expect(page.getByText("Continue learning")).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "1 of 2 lessons" })).toHaveAttribute("aria-valuenow", "50");

  await page.goto("/student/bookmarks");
  await expect(page.getByRole("link", { name: "Balancing equations" })).toBeVisible();

  const { rows } = await sql(
    `SELECT lp.status FROM lesson_progress lp JOIN lessons l ON l.id = lp."lessonId" WHERE l.title = 'Balancing equations' AND l."topicId" IN
     (SELECT t.id FROM topics t JOIN subjects s ON s.id = t."subjectId" WHERE s."courseId" = $1)`,
    [course.id],
  );
  expect(rows).toEqual([{ status: "COMPLETED" }]);
});

test("paid course request is approved by an admin and the student is notified", async ({ page, browser }, info) => {
  const tag = `${info.project.name}-${Date.now()}`;
  const course = await makeCourse(`paid-${tag}`, false);
  await activeStudent(page, `payer-${tag}@example.test`);

  await page.goto(`/student/courses/${course.slug}`);
  await expect(page.getByRole("link", { name: "Balancing equations" })).toHaveCount(0); // locked
  await page.getByRole("button", { name: "Request to join" }).click();
  await expect(page.getByText("Request sent")).toBeVisible();

  // A student can't open the admin queue.
  await page.goto("/admin/enrolments");
  await expect(page).toHaveURL(/denied=1/);

  const ctx = await browser.newContext();
  const admin = await ctx.newPage();
  const adminId = await activeStudent(admin, `admin-${tag}@example.test`);
  await sql(`INSERT INTO user_roles ("userId", role, "grantedAt") VALUES ($1, 'ACADEMY_ADMIN', now())`, [adminId]);
  await admin.goto("/admin/enrolments");
  const row = admin.getByRole("row").filter({ hasText: `E2E paid course paid-${tag}` });
  await row.getByRole("button", { name: "Approve" }).click();
  await expect(admin.getByRole("row").filter({ hasText: `E2E paid course paid-${tag}` })).toHaveCount(0);
  await ctx.close();

  await page.goto("/student/notifications");
  await page.getByRole("listitem").filter({ hasText: "You can now start" }).getByRole("link", { name: "Open" }).click();
  await expect(page.getByRole("link", { name: "Balancing equations" })).toBeVisible();
});
