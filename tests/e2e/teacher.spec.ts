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
  await page.getByLabel("Full name").fill(role === "TEACHER" ? "E2E Teacher" : "E2E Learner");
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

test("teacher builds a lesson with maths, a video and a PDF, and an enrolled student sees it", async ({ page, browser }, info) => {
  const tag = `${info.project.name}-${Date.now()}`;
  const g = await sql(`SELECT id FROM grades WHERE level = 8`);
  const c = await sql(
    `INSERT INTO courses (id, slug, title, "gradeId", medium, status, "isFree", "sortOrder", "createdAt", "updatedAt")
     VALUES (gen_random_uuid(), $1, $2, $3, 'SINHALA', 'PUBLISHED', false, 0, now(), now()) RETURNING id`,
    [`e2e-teach-${tag}`, `E2E teaching ${tag}`, g.rows[0].id],
  );
  const courseId = c.rows[0].id as string;
  const teacherId = await account(page, `teacher-${tag}@example.test`, "TEACHER");
  await sql(`INSERT INTO course_teachers ("courseId", "teacherId", role, "assignedAt") VALUES ($1, $2, 'LEAD', now())`, [courseId, teacherId]);

  // Dashboard lists the assigned course with real counts.
  await page.goto("/teacher");
  const row = page.getByRole("listitem").filter({ hasText: `E2E teaching ${tag}` });
  await expect(row).toBeVisible();
  await row.getByRole("link", { name: "Edit lessons" }).click();

  // Build the outline.
  await page.getByLabel("New subject name").fill("Algebra");
  await page.getByRole("button", { name: "Add subject" }).click();
  await page.getByLabel("New topic in Algebra").fill("Quadratics");
  await page.getByRole("button", { name: "Add topic" }).click();
  await page.getByLabel("New lesson in Quadratics").fill("Factorising");
  await page.getByRole("button", { name: "Add lesson" }).click();
  await expect(page).toHaveURL(/\/teacher\/lessons\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: "Factorising" })).toBeVisible();

  // Notes with a live KaTeX preview, then save.
  await page.getByLabel("Lesson notes").fill("Solve $x^2 - 5x + 6 = 0$ by factorising.");
  await expect(page.getByTestId("lesson-preview").locator(".katex")).toBeVisible();
  await page.getByRole("button", { name: "Save lesson" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();

  // A bad video link is refused with a message; a YouTube link is accepted.
  await page.getByLabel("YouTube or Vimeo link").fill("https://example.com/clip.mp4");
  await page.getByRole("button", { name: "Add video" }).click();
  await expect(page.getByText(/Paste a YouTube or Vimeo video link/)).toBeVisible();
  await page.getByLabel("YouTube or Vimeo link").fill("https://youtu.be/dQw4w9WgXcQ");
  await page.getByRole("button", { name: "Add video" }).click();
  await expect(page.getByText("YouTube video")).toBeVisible();

  // Upload a PDF through the signed-URL flow (to the test storage server).
  await page.getByLabel("Choose a PDF or image to upload").setInputFiles({
    name: "Factorising worksheet.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4\n% e2e worksheet\n"),
  });
  await expect(page.getByText("Factorising worksheet.pdf was added.")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Factorising worksheet.pdf ·" })).toBeVisible();

  // A student can't see the draft, then can once it's published.
  const lessonUrl = new URL(page.url()).pathname.replace("/teacher/", "/student/");
  const student = await studentPage(browser, tag, courseId);
  await student.page.goto(lessonUrl, { waitUntil: "domcontentloaded" }); // the YouTube embed may never finish loading offline
  await expect(student.page.getByRole("heading", { name: "Factorising" })).toHaveCount(0);

  await page.getByRole("button", { name: "Publish lesson" }).click();
  await expect(page.getByRole("button", { name: "Move back to draft" })).toBeVisible();

  await student.page.goto(lessonUrl, { waitUntil: "domcontentloaded" }); // the YouTube embed may never finish loading offline
  await expect(student.page.getByRole("heading", { name: "Factorising" })).toBeVisible();
  await expect(student.page.locator(".katex").first()).toBeVisible();
  await expect(student.page.locator('iframe[src*="youtube-nocookie.com/embed/dQw4w9WgXcQ"]')).toBeVisible();
  const fileLink = student.page.getByRole("link", { name: /Factorising worksheet\.pdf/ });
  const href = await fileLink.getAttribute("href");
  const res = await student.page.request.get(href!);
  expect(res.status()).toBe(200);
  expect(await res.text()).toContain("e2e worksheet");

  // Anyone without access gets a 404 for the same file.
  const anon = await browser.newContext();
  expect((await anon.request.get(`http://localhost:3200${href}`, { maxRedirects: 0 })).status()).toBe(404);
  await anon.close();

  // The teacher sees the student on the progress page; the student can't open teacher pages.
  await page.goto(`/teacher/courses/${courseId}/students`);
  await expect(page.getByRole("row").filter({ hasText: "E2E Learner" })).toBeVisible();
  await student.page.goto(`/teacher/courses/${courseId}`);
  await expect(student.page).not.toHaveURL(/\/teacher\//);
  await student.ctx.close();
});
