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

async function student(page: Page, email: string, name: string) {
  await page.goto("/register");
  await page.getByLabel("Full name").fill(name);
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
  const { rows } = await sql(
    `UPDATE users u SET status = 'ACTIVE' FROM student_profiles p WHERE u.email = $1 AND p."userId" = u.id RETURNING u.id, p."studentCode"`,
    [email],
  );
  return { id: rows[0].id as string, code: rows[0].studentCode as string };
}

test("a parent registers with the child's code, the academy approves, and the parent sees only their child", async ({ page, browser }, info) => {
  const tag = `${info.project.name}-${Date.now()}`;
  const childName = `Nimali E2E${tag.replace(/[^a-z0-9]/gi, "")}`;

  // A student, whose code the parent copies from the child's account page.
  const sctx = await browser.newContext();
  const spage = await sctx.newPage();
  const child = await student(spage, `child-${tag}@example.test`, childName);
  await spage.goto("/account");
  await expect(spage.getByText(child.code)).toBeVisible();
  const other = await student(spage, `other-${tag}@example.test`, `Kasun Other ${tag}`);

  // The parent registers. A wrong name is refused first, without creating an account.
  await page.goto("/register/parent");
  await page.getByLabel("Your full name").fill("E2E Mother");
  await page.getByLabel("Phone or WhatsApp").fill("0777654321");
  await page.getByLabel("Student code").fill(child.code.toLowerCase());
  await page.getByLabel("Child's name").fill("Somebody Else");
  await page.getByLabel("You are their").selectOption("MOTHER");
  const email = `parent-${tag}@example.test`;
  await page.getByLabel("Email for logging in").fill(email);
  await page.getByLabel(/^Password/).fill("e2e password 1");
  await page.getByLabel("Confirm password").fill("e2e password 1");
  await page.getByLabel(/I accept the terms/).check();
  await page.getByRole("button", { name: "Create parent account" }).click();
  await expect(page.getByText(/couldn't match that student code and name/)).toBeVisible();
  expect((await sql("SELECT 1 FROM users WHERE email = $1", [email])).rowCount).toBe(0);
  // Choices survive the error, so only the wrong field needs fixing.
  await expect(page.getByLabel("You are their")).toHaveValue("MOTHER");
  await expect(page.getByLabel(/I accept the terms/)).toBeChecked();

  await page.getByLabel("Child's name").fill(childName.split(" ")[0]!);
  await page.getByLabel(/^Password/).fill("e2e password 1");
  await page.getByLabel("Confirm password").fill("e2e password 1");
  await page.getByRole("button", { name: "Create parent account" }).click();
  await expect(page).toHaveURL(/\/account\?registered=parent/);

  // The academy reviews the request; the guardian name and phone match what the student gave.
  const actx = await browser.newContext();
  const apage = await actx.newPage();
  await apage.goto("/register");
  const admin = await student(apage, `admin-${tag}@example.test`, `E2E Admin ${tag}`);
  await sql(`INSERT INTO user_roles ("userId", role, "grantedAt") VALUES ($1, 'ACADEMY_ADMIN', now())`, [admin.id]);
  await apage.goto("/admin/parent-links");
  const card = apage.getByRole("listitem").filter({ hasText: email });
  await expect(card.getByText(childName)).toBeVisible();
  await card.getByRole("button", { name: "Approve link" }).click();
  await expect(apage.getByText("Link approved.")).toBeVisible();

  // The parent now sees the child and their progress, and nothing about another student.
  await page.goto("/parent");
  await expect(page.getByRole("link", { name: childName }).first()).toBeVisible();
  await page.goto(`/parent/children/${child.id}`);
  await expect(page.getByRole("heading", { name: childName })).toBeVisible();
  await expect(page.getByText("No lessons opened recently")).toBeVisible();
  await page.goto(`/parent/children/${other.id}`);
  await expect(page.getByText("This page could not be found")).toBeVisible();

  // The child can see who is linked to them.
  const cctx = await browser.newContext();
  const cpage = await cctx.newPage();
  await cpage.goto("/login");
  await cpage.getByLabel("Email").fill(`child-${tag}@example.test`);
  await cpage.getByLabel("Password").fill("e2e password 1");
  await cpage.getByRole("button", { name: "Log in" }).click();
  await expect(cpage).not.toHaveURL(/\/login/);
  await cpage.goto("/student/profile");
  await expect(cpage.getByRole("listitem").filter({ hasText: "E2E Mother (Mother)" })).toBeVisible();
  await cctx.close();

  // When the academy ends the link, access stops at once.
  await sql(`UPDATE parent_student_links SET status = 'REVOKED' WHERE "studentId" = $1`, [child.id]);
  await page.goto(`/parent/children/${child.id}`);
  await expect(page.getByText("This page could not be found")).toBeVisible();

  await sctx.close();
  await actx.close();
});
