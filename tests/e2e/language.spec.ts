import { expect, test } from "@playwright/test";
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

test("the language switch changes the site to Sinhala, keeps it across pages and can go back", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Master mathematics with");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");

  await page.getByRole("button", { name: "සිංහල" }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("ගණිතය ප්‍රගුණ කරන්න");
  await expect(page.locator("html")).toHaveAttribute("lang", "si");

  // The choice is remembered on other pages, including the registration form.
  await page.goto("/register");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("ශිෂ්‍යයෙකු ලියාපදිංචි කරන්න");
  await expect(page.getByLabel("සම්පූර්ණ නම")).toBeVisible();
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "ඇතුළු වන්න" })).toBeVisible();

  await page.getByRole("button", { name: "English" }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Log in");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test("a signed-in student sees the portal in Sinhala and the choice is saved on the account", async ({ page }, info) => {
  await sql("DELETE FROM rate_limits");
  const email = `si-${info.project.name}-${Date.now()}@example.test`;
  await page.goto("/register");
  await page.getByLabel("Full name").fill("Sinhala Reader");
  await page.getByLabel("Grade").selectOption({ label: "Grade 8" });
  await page.getByLabel("Medium").selectOption("SINHALA");
  await page.getByRole("group", { name: "Parent or guardian" }).getByLabel("Name").fill("E2E Mother");
  await page.getByLabel("Phone or WhatsApp").fill("077 765 4321");
  await page.getByLabel("Email for logging in").fill(email);
  await page.getByLabel(/^Password/).fill("e2e password 1");
  await page.getByLabel("Confirm password").fill("e2e password 1");
  await page.getByLabel(/I am the student's parent or guardian/).check();
  await page.getByLabel(/I accept the terms/).check();
  await page.getByRole("button", { name: "Register" }).click();
  await expect(page).toHaveURL(/\/account\?registered=1/);
  await sql(`UPDATE users SET status = 'ACTIVE' WHERE email = $1`, [email]);

  await page.getByRole("button", { name: "සිංහල" }).first().click();
  await expect(page.getByText("ලියාපදිංචිය ලැබුණි", { exact: true })).toBeVisible();
  const { rows } = await sql(`SELECT "preferredLang" FROM users WHERE email = $1`, [email]);
  expect(rows[0].preferredLang).toBe("si");

  await page.goto("/student");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("උපකරණ පුවරුව");
  await expect(page.locator('nav[aria-label="Portal"] a[href="/student/courses"]')).toHaveText("මගේ පාඨමාලා");
  await page.goto("/student/courses");
  await expect(page.getByRole("heading", { level: 2, name: "ඇතුළත් වී ඇති" })).toBeVisible();
});
