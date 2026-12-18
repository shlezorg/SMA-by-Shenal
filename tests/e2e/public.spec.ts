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

test("public pages load with the educator, navigation and no invented figures", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Master mathematics with");
  await expect(page.getByRole("img", { name: /Kavishka Shenal, founder and mathematics educator/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Grade 8/ }).first()).toBeVisible();
  // The design mockup's unverified figures must not appear.
  const body = await page.locator("body").innerText();
  for (const claim of ["10,000+", "500+", "4.9", "Tharushi"]) expect(body).not.toContain(claim);

  for (const [path, heading] of [
    ["/courses", "Maths courses by grade"],
    ["/timetable", "Live classes"],
    ["/fees", "Class fees"],
    ["/about", "Kavishka Shenal"],
    ["/contact", "Send us a message"],
    ["/privacy", "Privacy Policy"],
    ["/terms", "Terms and conditions"],
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(heading);
    // smartmathsacademy.com belongs to someone else and must never be linked.
    expect(await page.content()).not.toContain("smartmathsacademy.com");
  }
});

test("contact form validates, saves the message, and an admin can close it", async ({ page, browser }, info) => {
  const tag = `e2e-${info.project.name}-${Date.now()}`;
  await page.goto("/contact?topic=FEES");
  await expect(page.getByLabel("Topic")).toHaveValue("FEES");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByText("Enter your name.")).toBeVisible();

  await page.getByLabel("Your name").fill("E2E Parent");
  await page.getByLabel("Email").fill(`${tag}@example.test`);
  await page.getByLabel("Message").fill(`Question about fees ${tag}`);
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByText("Thank you, your message has been sent.")).toBeVisible();
  const { rows } = await sql("SELECT topic, status FROM enquiries WHERE email = $1", [`${tag}@example.test`]);
  expect(rows).toEqual([{ topic: "FEES", status: "NEW" }]);

  // Anonymous visitors cannot open the inbox.
  await page.goto("/admin/enquiries");
  await expect(page).toHaveURL(/\/login/);

  // An academy admin sees and closes the message.
  const adminEmail = `admin-${tag}@example.test`;
  const ctx = await browser.newContext();
  const admin = await ctx.newPage();
  await admin.goto("/register");
  await admin.getByLabel("Full name").fill("E2E Admin");
  await admin.getByLabel("Grade").selectOption({ label: "Grade 8" });
  await admin.getByLabel("Medium").selectOption("SINHALA");
  await admin.getByRole("group", { name: "Parent or guardian" }).getByLabel("Name").fill("E2E Guardian");
  await admin.getByLabel("Phone or WhatsApp").fill("077 123 4567");
  await admin.getByLabel("Email for logging in").fill(adminEmail);
  await admin.getByLabel(/^Password/).fill("e2e password 1");
  await admin.getByLabel("Confirm password").fill("e2e password 1");
  await admin.getByLabel(/I am the student's parent or guardian/).check();
  await admin.getByLabel(/I accept the terms/).check();
  await admin.getByRole("button", { name: "Register" }).click();
  await expect(admin).toHaveURL(/\/account\?registered=1/);
  const u = await sql("SELECT id FROM users WHERE email = $1", [adminEmail]);
  await sql(`INSERT INTO user_roles ("userId", role, "grantedAt") VALUES ($1, 'ACADEMY_ADMIN', now())`, [u.rows[0].id]);
  await sql(`UPDATE users SET status = 'ACTIVE' WHERE id = $1`, [u.rows[0].id]);

  await admin.goto("/admin/enquiries");
  const item = admin.getByRole("listitem").filter({ hasText: `Question about fees ${tag}` });
  await expect(item).toBeVisible();
  await item.getByRole("button", { name: "Mark handled" }).click();
  await expect(admin.getByRole("listitem").filter({ hasText: `Question about fees ${tag}` })).toHaveCount(0);
  const after = await sql("SELECT status FROM enquiries WHERE email = $1", [`${tag}@example.test`]);
  expect(after.rows[0].status).toBe("HANDLED");
  await ctx.close();
});
