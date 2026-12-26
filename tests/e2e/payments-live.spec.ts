import { createHash, createHmac } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import pg from "pg";

const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
const sql = (text: string, params: unknown[] = []) => pool.query(text, params);
const MERCHANT = "1200001";
const SECRET = "e2e-merchant-secret-value";
const md5 = (s: string) => createHash("md5").update(s).digest("hex").toUpperCase();

test.afterAll(() => pool.end());
test.beforeAll(async () => {
  await sql("DELETE FROM rate_limits");
  await sql(
    `INSERT INTO grades (id, level, name, "isActive", "sortOrder", "createdAt", "updatedAt")
     VALUES (gen_random_uuid(), 8, 'Grade 8', true, 8, now(), now())
     ON CONFLICT (level) DO UPDATE SET "isActive" = true`,
  );
});

async function account(page: Page, email: string, role: "TEACHER" | "STUDENT") {
  await page.goto("/register");
  await page.getByLabel("Full name").fill(role === "TEACHER" ? "E2E Teacher" : "E2E Payer");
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

async function paidCourse(tag: string) {
  const g = await sql(`SELECT id FROM grades WHERE level = 8`);
  const c = await sql(
    `INSERT INTO courses (id, slug, title, "gradeId", medium, status, "isFree", "sortOrder", "createdAt", "updatedAt")
     VALUES (gen_random_uuid(), $1, $2, $3, 'SINHALA', 'PUBLISHED', false, 0, now(), now()) RETURNING id`,
    [`e2e-pay-${tag}`, `E2E paid ${tag}`, g.rows[0].id],
  );
  const courseId = c.rows[0].id as string;
  const s = await sql(`INSERT INTO subjects (id, "courseId", title, "sortOrder", "createdAt", "updatedAt") VALUES (gen_random_uuid(), $1, 'Algebra', 0, now(), now()) RETURNING id`, [courseId]);
  const t = await sql(`INSERT INTO topics (id, "subjectId", title, "sortOrder", "createdAt", "updatedAt") VALUES (gen_random_uuid(), $1, 'Equations', 0, now(), now()) RETURNING id`, [s.rows[0].id]);
  await sql(
    `INSERT INTO lessons (id, "topicId", title, status, "isPreview", "sortOrder", "createdAt", "updatedAt")
     VALUES (gen_random_uuid(), $1, 'Paid lesson one', 'PUBLISHED', false, 0, now(), now())`,
    [t.rows[0].id],
  );
  await sql(
    `INSERT INTO plans (id, code, name, "courseId", "amountMinor", currency, interval, "intervalCount", "trialDays", "isActive", "createdAt", "updatedAt")
     VALUES (gen_random_uuid(), $1, 'Monthly fee', $2, 150000, 'LKR', 'MONTH', 1, 0, true, now(), now())`,
    [`e2e-plan-${tag}`, courseId],
  );
  return { courseId, slug: `e2e-pay-${tag}` };
}

function notification(orderId: string, status: string, amount = "1500.00", sigSecret = SECRET) {
  const f = { merchant_id: MERCHANT, order_id: orderId, payment_id: `E2E${Date.now()}${status}`, payhere_amount: amount, payhere_currency: "LKR", status_code: status };
  const md5sig = md5(f.merchant_id + f.order_id + f.payhere_amount + f.payhere_currency + f.status_code + md5(sigSecret));
  return new URLSearchParams({ ...f, md5sig, method: "VISA", card_no: "************1234" }).toString();
}

test("student pays through PayHere checkout; only a signed notification opens the course", async ({ page, request }, info) => {
  const tag = `${info.project.name}-${Date.now()}`;
  const { slug } = await paidCourse(tag);
  await account(page, `payer-${tag}@example.test`, "STUDENT");

  // PayHere's sandbox is not reachable from tests: capture what the browser posts to it.
  let posted = "";
  await page.route("https://sandbox.payhere.lk/**", async (route) => {
    posted = route.request().postData() ?? "";
    await route.fulfill({ contentType: "text/html", body: "<h1>PayHere sandbox stand-in</h1>" });
  });

  await page.goto(`/student/courses/${slug}`);
  await expect(page.getByRole("heading", { name: "Pay the course fee online" })).toBeVisible();
  await expect(page.getByText("Rs. 1,500 · per month")).toBeVisible();
  await page.getByRole("button", { name: "Pay Rs. 1,500" }).click();
  await expect(page.getByText("PayHere sandbox stand-in")).toBeVisible();

  const form = new URLSearchParams(posted);
  const orderId = form.get("order_id")!;
  expect(orderId).toMatch(/^SMA-/);
  expect(form.get("merchant_id")).toBe(MERCHANT);
  expect(form.get("amount")).toBe("1500.00");
  expect(form.get("currency")).toBe("LKR");
  expect(form.get("hash")).toBe(md5(MERCHANT + orderId + "1500.00" + "LKR" + md5(SECRET)));
  expect(form.get("notify_url")).toMatch(/\/api\/payhere\/notify$/);
  expect(form.get("card_no")).toBeNull();

  // Coming back from PayHere proves nothing: the course is still locked.
  await page.goto(`/student/payments/${orderId}`);
  await expect(page.getByText("Waiting for PayHere to confirm")).toBeVisible();
  await page.goto(`/student/courses/${slug}`);
  await expect(page.getByRole("link", { name: "Start the first lesson" })).toHaveCount(0);

  // A forged or underpaid notification changes nothing.
  const headers = { "content-type": "application/x-www-form-urlencoded" };
  expect((await request.post("/api/payhere/notify", { headers, data: notification(orderId, "2", "1500.00", "wrong-secret") })).status()).toBe(400);
  expect((await request.post("/api/payhere/notify", { headers, data: notification(orderId, "2", "1.00") })).status()).toBe(200);
  await page.goto(`/student/payments/${orderId}`);
  await expect(page.getByText("Waiting for PayHere to confirm")).toBeVisible();

  // The real, signed notification opens the course.
  expect((await request.post("/api/payhere/notify", { headers, data: notification(orderId, "2") })).status()).toBe(200);
  await page.goto(`/student/payments/${orderId}`);
  await expect(page.getByText("Payment received").first()).toBeVisible();
  await page.goto(`/student/courses/${slug}`);
  await expect(page.getByRole("link", { name: "Start the first lesson" })).toBeVisible();
  await page.goto("/student/payments");
  await expect(page.getByText(`E2E paid ${tag}`)).toBeVisible();
  await expect(page.getByText("Paid", { exact: true })).toBeVisible();
});

test("teacher schedules a class; an enrolled student joins it when the window opens", async ({ page, browser, request }, info) => {
  const tag = `${info.project.name}-${Date.now()}`;
  const { courseId } = await paidCourse(`live-${tag}`);
  const teacherId = await account(page, `lt-${tag}@example.test`, "TEACHER");
  await sql(`INSERT INTO course_teachers ("courseId", "teacherId", role, "assignedAt") VALUES ($1, $2, 'LEAD', now())`, [courseId, teacherId]);

  const sctx = await browser.newContext();
  const spage = await sctx.newPage();
  const studentId = await account(spage, `ls-${tag}@example.test`, "STUDENT");
  await sql(
    `INSERT INTO enrolments (id, "studentId", "courseId", status, source, "startsAt", "createdAt", "updatedAt")
     VALUES (gen_random_uuid(), $1, $2, 'ACTIVE', 'MANUAL', now() - interval '1 day', now(), now())`,
    [studentId, courseId],
  );

  // Schedule for tomorrow, 18:00 Sri Lanka time. Zoom is not connected here, so a link is pasted.
  const tomorrow = new Date(Date.now() + 36 * 3600_000).toISOString().slice(0, 10);
  await page.goto(`/teacher/courses/${courseId}/live`);
  await expect(page.getByRole("option", { name: "Create a Zoom meeting" })).toHaveCount(0);
  await page.getByLabel(/^Title/).fill(`E2E revision class ${tag}`);
  await page.getByLabel(/^Date/).fill(tomorrow);
  await page.getByLabel(/^Start time/).fill("18:00");
  await page.getByLabel("Meeting link").fill("https://meet.example.test/e2e-room");
  await page.getByRole("button", { name: "Schedule class" }).click();
  await expect(page.getByText("Saved. Enrolled students were notified.")).toBeVisible();
  await expect(page.getByText(`E2E revision class ${tag}`)).toBeVisible();

  // The public timetable shows the class but never the link.
  await page.goto("/timetable");
  await expect(page.getByText(`E2E revision class ${tag}`)).toBeVisible();
  await expect(page.locator("body")).not.toContainText("meet.example.test");

  // The student sees it, but joining is closed until 15 minutes before.
  await spage.goto("/student/live");
  await expect(spage.getByText(`E2E revision class ${tag}`)).toBeVisible();
  await expect(spage.getByText("Join opens 15 minutes before")).toBeVisible();
  await expect(spage.getByRole("button", { name: "Join class" })).toHaveCount(0);
  await expect(spage.locator("body")).not.toContainText("meet.example.test");

  // Move the class to start in 5 minutes: the join button appears and redirects to the meeting.
  const { rows } = await sql(`SELECT id FROM live_classes WHERE title = $1`, [`E2E revision class ${tag}`]);
  await sql(`UPDATE live_classes SET "startsAt" = now() + interval '5 minutes', "endsAt" = now() + interval '65 minutes' WHERE id = $1`, [rows[0].id]);
  await spage.route("https://meet.example.test/**", (route) => route.fulfill({ contentType: "text/html", body: "<h1>Meeting room stand-in</h1>" }));
  await spage.goto("/student/live");
  await spage.getByRole("button", { name: "Join class" }).click();
  await expect(spage.getByText("Meeting room stand-in")).toBeVisible();
  const att = await sql(`SELECT status, source FROM attendance WHERE "liveClassId" = $1`, [rows[0].id]);
  expect(att.rows).toEqual([{ status: "PRESENT", source: "JOIN_CLICK" }]);

  // Zoom's signed webhook marks it live; an unsigned one is refused.
  const mid = String(Date.now());
  await sql(`UPDATE live_classes SET provider = 'ZOOM', "providerMeetingId" = $2 WHERE id = $1`, [rows[0].id, mid]);
  const body = JSON.stringify({ event: "meeting.started", payload: { object: { id: mid } } });
  const ts = String(Math.floor(Date.now() / 1000));
  const sig = `v0=${createHmac("sha256", "e2e-zoom-webhook-secret").update(`v0:${ts}:${body}`).digest("hex")}`;
  expect((await request.post("/api/zoom/webhook", { data: body, headers: { "content-type": "application/json" } })).status()).toBe(401);
  expect((await request.post("/api/zoom/webhook", { data: body, headers: { "content-type": "application/json", "x-zm-request-timestamp": ts, "x-zm-signature": sig } })).status()).toBe(200);
  expect((await sql(`SELECT status FROM live_classes WHERE id = $1`, [rows[0].id])).rows[0].status).toBe("LIVE");
  await sctx.close();
});
