import { expect, test, type Browser, type Page } from "@playwright/test";
import pg from "pg";

const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
const sql = (text: string, params: unknown[] = []) => pool.query(text, params);

test.afterAll(() => pool.end());
test.beforeAll(async () => {
  await sql("DELETE FROM rate_limits");
  await sql(
    `INSERT INTO grades (id, level, name, "isActive", "sortOrder", "createdAt", "updatedAt")
     VALUES (gen_random_uuid(), 8, 'Grade 8', true, 8, now(), now())
     ON CONFLICT (level) DO UPDATE SET "isActive" = true`,
  );
});

/** Registers through the real form, then sets the role and status the way an admin would. */
async function account(page: Page, email: string, role: "TEACHER" | "STUDENT") {
  await page.goto("/register");
  await page.getByLabel("Full name").fill(role === "TEACHER" ? "E2E Teacher" : "E2E Quiz Learner");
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
  const { rows } = await sql(`UPDATE users SET status = 'ACTIVE' WHERE email = $1 RETURNING id`, [email]);
  const id = rows[0].id as string;
  if (role === "TEACHER") {
    await sql(`DELETE FROM user_roles WHERE "userId" = $1`, [id]);
    await sql(`INSERT INTO user_roles ("userId", role, "grantedAt") VALUES ($1, 'TEACHER', now())`, [id]);
  }
  return id;
}

async function studentPage(browser: Browser, tag: string, courseId: string) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const id = await account(page, `learner-${tag}@example.test`, "STUDENT");
  await sql(
    `INSERT INTO enrolments (id, "studentId", "courseId", status, source, "startsAt", "createdAt", "updatedAt")
     VALUES (gen_random_uuid(), $1, $2, 'ACTIVE', 'MANUAL', now(), now(), now())`,
    [id, courseId],
  );
  return { ctx, page };
}

test("teacher writes a maths question and a quiz; an enrolled student takes it and is marked", async ({ page, browser }, info) => {
  const tag = `${info.project.name}-${Date.now()}`;
  const g = await sql(`SELECT id FROM grades WHERE level = 8`);
  const c = await sql(
    `INSERT INTO courses (id, slug, title, "gradeId", medium, status, "isFree", "sortOrder", "createdAt", "updatedAt")
     VALUES (gen_random_uuid(), $1, $2, $3, 'SINHALA', 'PUBLISHED', false, 0, now(), now()) RETURNING id, slug`,
    [`e2e-quiz-${tag}`, `E2E quiz course ${tag}`, g.rows[0].id],
  );
  const courseId = c.rows[0].id as string;
  const slug = c.rows[0].slug as string;
  const s = await sql(
    `INSERT INTO subjects (id, "courseId", title, "sortOrder", "createdAt", "updatedAt") VALUES (gen_random_uuid(), $1, 'Algebra', 0, now(), now()) RETURNING id`,
    [courseId],
  );
  await sql(`INSERT INTO topics (id, "subjectId", title, "sortOrder", "createdAt", "updatedAt") VALUES (gen_random_uuid(), $1, 'Brackets', 0, now(), now())`, [s.rows[0].id]);
  const teacherId = await account(page, `quizteacher-${tag}@example.test`, "TEACHER");
  await sql(`INSERT INTO course_teachers ("courseId", "teacherId", role, "assignedAt") VALUES ($1, $2, 'LEAD', now())`, [courseId, teacherId]);

  // Question bank: a maths expression question.
  await page.goto(`/teacher/courses/${courseId}`);
  await page.getByRole("link", { name: "Question bank" }).click();
  await expect(page).toHaveURL(/\/questions$/);
  await page.getByRole("link", { name: "New question" }).click();
  await expect(page).toHaveURL(/\/questions\/new$/);
  await page.getByLabel("Question type").selectOption("EXPRESSION");
  await page.getByRole("combobox", { name: "Topic" }).selectOption({ label: "Algebra: Brackets" });
  await page.getByRole("textbox", { name: /^Question/ }).fill("Expand $2(x+3)$");
  await page.getByRole("textbox", { name: /^Correct answer/ }).fill("2x+6");
  await expect(page.getByText("Reads as:").first()).toBeVisible();
  await page.getByLabel("Worked solution or explanation").fill("Multiply each term in the bracket by 2.");
  await page.getByRole("button", { name: "Save and publish" }).click();
  await expect(page).toHaveURL(/\/questions\?ok=/);
  await expect(page.getByText("Expand").first()).toBeVisible();

  // Quiz: create, add the question, publish.
  await page.goto(`/teacher/courses/${courseId}/assessments`);
  await page.getByRole("link", { name: "New quiz" }).click();
  await expect(page).toHaveURL(/\/assessments\/new$/);
  await page.getByRole("textbox", { name: /^Title/ }).fill("Brackets check");
  await page.getByLabel("Pass mark (%)").fill("50");
  await page.getByRole("button", { name: "Create quiz" }).click();
  await expect(page).toHaveURL(/\/teacher\/assessments\/[0-9a-f-]{36}\?ok=created/);
  await page.getByRole("checkbox", { name: /Expand/ }).check();
  await page.getByRole("button", { name: "Save questions" }).click();
  await expect(page.getByText("1 question ·")).toBeVisible();
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByText("Published").first()).toBeVisible();

  // Student takes it.
  const { ctx, page: sp } = await studentPage(browser, `quiz-${tag}`, courseId);
  await sp.goto(`/student/courses/${slug}`);
  const quiz = sp.locator("#quizzes").getByRole("listitem").filter({ hasText: "Brackets check" });
  await quiz.getByRole("button", { name: "Start" }).click();
  await expect(sp).toHaveURL(/\/student\/attempts\/[0-9a-f-]{36}$/);
  await sp.getByLabel("Your answer").fill("2(3+x)");
  await expect(sp.getByText("Saved")).toBeVisible({ timeout: 10_000 });
  await sp.getByRole("button", { name: "Submit quiz" }).click();
  await expect(sp.getByText("100%")).toBeVisible();
  await expect(sp.getByText("Correct", { exact: true })).toBeVisible();
  await expect(sp.getByText("Passed")).toBeVisible();
  await expect(sp.getByText("Multiply each term in the bracket by 2.")).toBeVisible();

  // Back on the course page the quiz offers the result.
  await sp.goto(`/student/courses/${slug}`);
  await expect(sp.locator("#quizzes").getByRole("link", { name: /See result/ })).toBeVisible();
  await ctx.close();

  // Teacher sees the result.
  await page.reload();
  await expect(page.getByText("E2E Quiz Learner")).toBeVisible();
});
