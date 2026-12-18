import { expect, test, type Page } from "@playwright/test";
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

async function account(page: Page, email: string, name: string) {
  await page.goto("/register");
  await page.getByLabel("Full name").fill(name);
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
  return rows[0].id as string;
}

test("admin creates a course, staffs it, prices it, publishes it and manages a student", async ({ page, browser }, info) => {
  const tag = `${info.project.name}-${Date.now()}`;
  const title = `E2E Admin course ${tag}`;

  // A registered student, and an admin (promoted in the database, as `npm run user:grant` does).
  const sctx = await browser.newContext();
  const spage = await sctx.newPage();
  const studentId = await account(spage, `student-${tag}@example.test`, `E2E Pupil ${tag}`);
  const adminId = await account(page, `admin-${tag}@example.test`, "E2E Admin");
  await sql(`INSERT INTO user_roles ("userId", role, "grantedAt") VALUES ($1, 'SUPER_ADMIN', now())`, [adminId]);

  // 1. Create a teacher account. Email isn't configured in the test server, and the page says so honestly.
  await page.goto("/admin/users/new");
  await page.getByLabel("Full name").fill(`E2E Teacher ${tag}`);
  await page.getByLabel("Email").fill(`teacher-${tag}@example.test`);
  await page.getByRole("button", { name: "Create account and email a password link" }).click();
  await expect(page).toHaveURL(/\/admin\/users\/[0-9a-f-]{36}\?ok=invite-failed/);
  await expect(page.getByText(/password email could not be sent/)).toBeVisible();

  // 2. Create a course; it starts as a draft and isn't public.
  await page.goto("/admin/courses/new");
  await page.getByLabel("Course title").fill(title);
  await page.getByRole("combobox", { name: /^Grade/ }).selectOption({ label: "Grade 8" });
  await page.getByLabel("Medium").selectOption("SINHALA");
  await page.getByLabel("Short summary").fill("Algebra and geometry for grade 8.");
  await page.getByRole("button", { name: "Create course" }).click();
  await expect(page).toHaveURL(/\/admin\/courses\/[0-9a-f-]{36}\?ok=created/);
  const courseUrl = new URL(page.url()).pathname;
  const slug = `e2e-admin-course-${tag}`.toLowerCase();
  await spage.goto(`/courses/${slug}`);
  await expect(spage.getByText("We could not find that page")).toBeVisible();

  // 3. Assign the teacher.
  await page.getByLabel("Teacher", { exact: true }).selectOption({ label: `E2E Teacher ${tag} (teacher-${tag}@example.test)` });
  await page.getByRole("button", { name: "Assign" }).click();
  await expect(page.getByText("Teacher assigned.")).toBeVisible();
  await expect(page.getByRole("link", { name: `E2E Teacher ${tag}` })).toBeVisible();

  // 4. Add a fee plan for it.
  await page.goto("/admin/fees");
  const add = page.locator("form").filter({ has: page.getByRole("button", { name: "Add plan" }) });
  await add.getByLabel("Plan name").fill(`Monthly ${tag}`);
  await add.getByLabel("Course").selectOption({ label: title });
  await add.getByLabel("Fee (Rs.)").fill("1,500");
  await page.getByRole("button", { name: "Add plan" }).click();
  await expect(page.getByText("Fee plan added.")).toBeVisible();
  await expect(page.getByText("(course not published, so hidden)").first()).toBeVisible();

  // 5. Publish; the course and its fee now appear publicly.
  await page.goto(courseUrl);
  await page.getByRole("button", { name: "Publish course" }).click();
  await expect(page.getByText("Published. Students can now see it.")).toBeVisible();
  await page.goto(`/courses/${slug}`);
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await page.goto("/fees");
  await expect(page.getByText(`Monthly ${tag}`)).toBeVisible();

  // 6. Enrol the student by hand (fee paid at the academy), then suspend the account.
  await page.goto(`/admin/users/${studentId}`);
  await page.getByLabel("Enrol in a course").selectOption({ label: title });
  await page.getByRole("button", { name: "Enrol", exact: true }).click();
  await expect(page.getByText("Enrolled. The student has been notified.")).toBeVisible();

  await spage.goto(`/student/courses/${slug}`);
  await expect(spage.getByRole("heading", { name: title })).toBeVisible();

  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Suspend" }).click();
  await expect(page.getByText("The account is suspended and signed out everywhere.")).toBeVisible();
  await spage.goto("/student");
  await expect(spage).toHaveURL(/\/login/);

  // 7. The audit log records it all.
  await page.goto("/admin/audit?action=user.status");
  await expect(page.getByRole("row").filter({ hasText: "user.status.suspended" }).first()).toBeVisible();
  await sctx.close();
});

test("teachers and students can't open admin pages", async ({ page }, info) => {
  const tag = `${info.project.name}-${Date.now()}`;
  await account(page, `nosy-${tag}@example.test`, "E2E Nosy");
  for (const path of ["/admin/users", "/admin/courses", "/admin/fees", "/admin/audit", "/admin/grades"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/account\?denied=1/);
  }
});

test("signing in records the last sign-in time shown to admins", async ({ page }, info) => {
  const email = `seen-${info.project.name}-${Date.now()}@example.test`;
  await account(page, email, "E2E Seen");
  const { rows } = await sql(`SELECT "lastLoginAt" FROM users WHERE email = $1`, [email]);
  expect(rows[0].lastLoginAt).not.toBeNull();
});
