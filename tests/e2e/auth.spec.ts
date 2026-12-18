import { expect, test, type Page } from "@playwright/test";
import pg from "pg";

// Plain SQL for test setup (the generated Prisma client is ESM-only TypeScript).
const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
const sql = (text: string, params: unknown[] = []) => pool.query(text, params);

test.afterAll(() => pool.end());

async function register(page: Page, email: string) {
  await page.goto("/register");
  await page.getByLabel("Full name").fill("E2E Student");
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
}

async function logIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
}

test.beforeAll(async () => {
  // Registration is rate limited per address; start each run with a clean slate.
  await sql("DELETE FROM rate_limits");
  await sql(
    `INSERT INTO grades (id, level, name, "isActive", "sortOrder", "createdAt", "updatedAt")
     VALUES (gen_random_uuid(), 8, 'Grade 8', true, 8, now(), now())
     ON CONFLICT (level) DO UPDATE SET "isActive" = true`,
  );
});

test("protected pages send anonymous visitors to log in", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin/);
});

test("register → pending → admin approves → student reaches their dashboard", async ({ page, browser }, info) => {
  const email = `e2e-${info.project.name}-${Date.now()}@example.test`;

  // 1. Registration shows validation errors first, then succeeds.
  await page.goto("/register");
  await page.getByRole("button", { name: "Register" }).click();
  await expect(page.getByText("Enter the student's full name.")).toBeVisible();

  await register(page, email);
  await expect(page).toHaveURL(/\/account\?registered=1/);
  await expect(page.getByText("Registration received")).toBeVisible();
  await expect(page.getByText("Awaiting approval")).toBeVisible();

  // 2. A pending student cannot open the student portal.
  await page.goto("/student");
  await expect(page).toHaveURL(/\/account$/);

  // 3. An admin approves the registration in the admin portal.
  const adminEmail = `admin-${info.project.name}-${Date.now()}@example.test`;
  const adminCtx = await browser.newContext();
  const adminPage = await adminCtx.newPage();
  await register(adminPage, adminEmail);
  await expect(adminPage).toHaveURL(/\/account\?registered=1/);
  // Promote this account to academy admin directly in the database (what `npm run user:grant` does).
  const { rows } = await sql("SELECT id FROM users WHERE email = $1", [adminEmail]);
  await sql(`INSERT INTO user_roles ("userId", role, "grantedAt") VALUES ($1, 'ACADEMY_ADMIN', now())`, [rows[0].id]);
  await sql(`UPDATE users SET status = 'ACTIVE' WHERE id = $1`, [rows[0].id]);
  await adminPage.goto("/admin/registrations");
  const row = adminPage.getByRole("row").filter({ hasText: email });
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: "Approve" }).click();
  await expect(adminPage.getByRole("row").filter({ hasText: email })).toHaveCount(0);
  await adminCtx.close();

  // 4. The student now lands on their dashboard after logging in again.
  await page.goto("/account");
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/login/);
  await logIn(page, email, "e2e password 1");
  await expect(page).toHaveURL(/\/student$/);
  await expect(page.getByText("You’re not enrolled in a course yet")).toBeVisible();

  // 5. A student cannot open admin pages.
  await page.goto("/admin/registrations");
  await expect(page).toHaveURL(/\/account\?denied=1/);
});

test("wrong password shows a generic error", async ({ page }) => {
  await logIn(page, "nobody@example.test", "not the password");
  await expect(page.getByText("The email or password is incorrect.")).toBeVisible();
});
