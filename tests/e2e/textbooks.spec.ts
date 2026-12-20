import { expect, test } from "@playwright/test";
import pg from "pg";

const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
const sql = (text: string, params: unknown[] = []) => pool.query(text, params);

test.afterAll(() => pool.end());
test.beforeAll(async () => {
  await sql("DELETE FROM rate_limits");
  await sql(
    `INSERT INTO grades (id, level, name, "isActive", "sortOrder", "createdAt", "updatedAt")
     VALUES (gen_random_uuid(), 6, 'Grade 6', true, 6, now(), now())
     ON CONFLICT (level) DO UPDATE SET "isActive" = true`,
  );
});


test("an admin imports the Grade 6 textbook pack as draft quizzes, and importing again changes nothing", async ({ page }, info) => {
  const email = `textbook-admin-${info.project.name}-${Date.now()}@example.test`;
  await page.goto("/register");
  await page.getByLabel("Full name").fill("E2E Admin");
  await page.getByLabel("Grade").selectOption({ label: "Grade 6" });
  await page.getByLabel("Medium").selectOption("ENGLISH");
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
  await sql(`DELETE FROM user_roles WHERE "userId" = $1`, [rows[0].id]);
  await sql(`INSERT INTO user_roles ("userId", role, "grantedAt") VALUES ($1, 'ACADEMY_ADMIN', now())`, [rows[0].id]);

  await page.goto("/admin/textbooks");
  const card = page.getByRole("heading", { name: "Grade 6 Mathematics" }).locator("xpath=ancestor::*[.//form][1]");
  await expect(card).toContainText("25 chapters");
  await card.getByLabel("Add to course").selectOption("new");
  await card.getByRole("button", { name: "Import" }).click();
  await expect(page.getByText(/Imported \d+ questions and 25 draft quizzes/)).toBeVisible({ timeout: 60_000 });

  const link = page.getByRole("link", { name: "Review and publish the quizzes" });
  await link.click();
  await expect(page.getByText("Chapter 1: Circles")).toBeVisible();
  await expect(page.getByText("Chapter 25: Area")).toBeVisible();
  const courseId = page.url().match(/courses\/([0-9a-f-]{36})/)![1];
  const q = await sql(
    `SELECT count(*)::int AS n FROM assessments WHERE "courseId" = $1 AND status = 'DRAFT'`,
    [courseId],
  );
  expect(q.rows[0].n).toBe(25);

  // Importing the same pack into the same course keeps what is there.
  await page.goto("/admin/textbooks");
  const again = page.getByRole("heading", { name: "Grade 6 Mathematics" }).locator("xpath=ancestor::*[.//form][1]");
  await again.getByLabel("Add to course").selectOption(courseId);
  await again.getByRole("button", { name: "Import" }).click();
  await expect(page.getByText("Imported 0 questions and 0 draft quizzes.")).toBeVisible({ timeout: 60_000 });
  const after = await sql(`SELECT count(*)::int AS n FROM assessments WHERE "courseId" = $1`, [courseId]);
  expect(after.rows[0].n).toBe(25);
});
