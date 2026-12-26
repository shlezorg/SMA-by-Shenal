import { createHash } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { ForbiddenError } from "@/lib/auth/permissions";
import { applyNotification, getCheckout, listPaymentsForAdmin, plansForCourse, startPayment } from "@/modules/billing/payments";
import { formatAmount, parseNotification, type PayHereConfig } from "@/modules/billing/payhere";
import { makeCourseWithLesson, makeUser, resetDb, testDb, uniq } from "./helpers";

const db = testDb();
beforeEach(() => resetDb(db));
afterAll(() => db.$disconnect());

const cfg: PayHereConfig = { merchantId: "1211149", merchantSecret: "test-secret-value", sandbox: true };
const md5 = (s: string) => createHash("md5").update(s).digest("hex").toUpperCase();

function signed(orderId: string, amountMinor: number, status = "2", over: Record<string, string> = {}) {
  const f = { merchant_id: cfg.merchantId, order_id: orderId, payment_id: "320032", payhere_amount: formatAmount(amountMinor), payhere_currency: "LKR", status_code: status, ...over };
  const md5sig = md5(f.merchant_id + f.order_id + f.payhere_amount + f.payhere_currency + f.status_code + md5(cfg.merchantSecret));
  const raw = { ...f, md5sig, method: "VISA", card_no: "************1234", card_holder_name: "A B" };
  return { n: parseNotification(new URLSearchParams(raw))!, raw };
}

async function setup(interval: "MONTH" | "ONE_TIME" = "MONTH") {
  const c = await makeCourseWithLesson(db);
  const student = await makeUser(db, ["STUDENT"]);
  await db.studentProfile.create({ data: { userId: student.id, studentCode: uniq("SMA-P"), gradeId: c.grade.id, medium: "SINHALA", guardianPhone: "0771234567" } });
  const plan = await db.plan.create({ data: { code: uniq("plan"), name: "Monthly fee", courseId: c.course.id, amountMinor: 150000, interval, intervalCount: 1 } });
  return { ...c, student, plan };
}

describe("online payment (PayHere, signed notifications only)", () => {
  it("lists the plans that apply to a course: its own and grade-wide, not other grades or inactive ones", async () => {
    const { course, grade, plan } = await setup();
    const gradePlan = await db.plan.create({ data: { code: "g1", name: "Grade plan", gradeId: grade.id, amountMinor: 200000, interval: "MONTH" } });
    const wrongMedium = await db.plan.create({ data: { code: "g2", name: "English only", gradeId: grade.id, medium: "ENGLISH", amountMinor: 1, interval: "MONTH" } });
    await db.plan.create({ data: { code: "g3", name: "Off", courseId: course.id, amountMinor: 1, interval: "MONTH", isActive: false } });
    const ids = (await plansForCourse(db, course.id)).map((p) => p.id);
    expect(ids).toEqual([plan.id, gradePlan.id]);
    expect(ids).not.toContain(wrongMedium.id);
  });

  it("starting a payment creates a PENDING order and grants nothing", async () => {
    const { course, student, plan } = await setup();
    const p = await startPayment(db, student, course.id, plan.id);
    const row = await db.payment.findUniqueOrThrow({ where: { orderId: p.orderId } });
    expect(row).toMatchObject({ status: "PENDING", amountMinor: 150000, currency: "LKR", gateway: "PAYHERE", courseId: course.id });
    expect(await db.enrolment.count()).toBe(0);
    const co = await getCheckout(db, student, p.orderId, cfg, { base: "https://sma.test" });
    expect(co.form).toMatchObject({ amount: "1500.00", order_id: p.orderId, notify_url: "https://sma.test/api/payhere/notify", phone: "0771234567" });
  });

  it("only the owner can open a checkout; other plans and unpublished courses are refused", async () => {
    const { course, student, plan } = await setup();
    const other = await makeUser(db, ["STUDENT"]);
    const p = await startPayment(db, student, course.id, plan.id);
    await expect(getCheckout(db, other, p.orderId, cfg, { base: "https://x" })).rejects.toThrow(/not found/);
    const foreign = await setup();
    await expect(startPayment(db, student, course.id, foreign.plan.id)).rejects.toThrow(/not available/);
    await expect(startPayment(db, await makeUser(db, ["PARENT"]), course.id, plan.id)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("a signed success activates the enrolment for one period, records the subscription and is idempotent", async () => {
    const { course, student, plan } = await setup();
    const { orderId } = await startPayment(db, student, course.id, plan.id);
    const now = new Date("2027-01-31T10:00:00Z");
    const { n, raw } = signed(orderId, 150000);
    expect(await applyNotification(db, cfg, n, raw, now)).toEqual({ ok: true, result: "paid" });

    const pay = await db.payment.findUniqueOrThrow({ where: { orderId } });
    expect(pay).toMatchObject({ status: "SUCCEEDED", gatewayPaymentId: "320032", method: "CARD" });
    expect(pay.subscriptionId).toBeTruthy();
    const e = await db.enrolment.findUniqueOrThrow({ where: { studentId_courseId: { studentId: student.id, courseId: course.id } } });
    expect(e).toMatchObject({ status: "ACTIVE", source: "SUBSCRIPTION" });
    expect(e.endsAt?.toISOString()).toBe("2027-02-28T10:00:00.000Z");
    expect(await db.notification.count({ where: { userId: student.id, type: "PAYMENT" } })).toBe(1);

    // PayHere retries: nothing is paid twice.
    expect(await applyNotification(db, cfg, n, raw, now)).toEqual({ ok: true, result: "duplicate" });
    expect(await db.subscription.count()).toBe(1);
    expect(await db.paymentEvent.count()).toBe(1);
  });

  it("card details are never stored", async () => {
    const { course, student, plan } = await setup();
    const { orderId } = await startPayment(db, student, course.id, plan.id);
    const { n, raw } = signed(orderId, 150000);
    await applyNotification(db, cfg, n, raw);
    const ev = await db.paymentEvent.findFirstOrThrow();
    expect(JSON.stringify(ev.payload)).not.toMatch(/card_|1234/);
  });

  it("renewing early extends from the current end, not from today", async () => {
    const { course, student, plan } = await setup();
    const first = await startPayment(db, student, course.id, plan.id);
    const a = signed(first.orderId, 150000);
    await applyNotification(db, cfg, a.n, a.raw, new Date("2027-01-10T00:00:00Z"));
    const second = await startPayment(db, student, course.id, plan.id);
    const b = signed(second.orderId, 150000, "2", { payment_id: "320099" });
    await applyNotification(db, cfg, b.n, b.raw, new Date("2027-02-01T00:00:00Z"));
    const e = await db.enrolment.findUniqueOrThrow({ where: { studentId_courseId: { studentId: student.id, courseId: course.id } } });
    expect(e.endsAt?.toISOString()).toBe("2027-03-10T00:00:00.000Z");
  });

  it("a one-time plan opens the course with no end date", async () => {
    const { course, student, plan } = await setup("ONE_TIME");
    const { orderId } = await startPayment(db, student, course.id, plan.id);
    const { n, raw } = signed(orderId, 150000);
    await applyNotification(db, cfg, n, raw);
    expect((await db.enrolment.findFirstOrThrow()).endsAt).toBeNull();
    await expect(startPayment(db, student, course.id, plan.id)).rejects.toThrow(/already have/);
  });

  it("a bad signature changes nothing but is stored for review", async () => {
    const { course, student, plan } = await setup();
    const { orderId } = await startPayment(db, student, course.id, plan.id);
    const { n, raw } = signed(orderId, 150000);
    const res = await applyNotification(db, cfg, { ...n, md5sig: "F".repeat(32) }, raw);
    expect(res).toEqual({ ok: false, reason: "bad-signature" });
    expect((await db.payment.findUniqueOrThrow({ where: { orderId } })).status).toBe("PENDING");
    expect(await db.enrolment.count()).toBe(0);
    expect((await db.paymentEvent.findFirstOrThrow()).signatureValid).toBe(false);
  });

  it("a correctly signed message with the wrong amount does not grant access", async () => {
    const { course, student, plan } = await setup();
    const { orderId } = await startPayment(db, student, course.id, plan.id);
    const { n, raw } = signed(orderId, 100); // genuine PayHere message, but Rs. 1.00
    expect(await applyNotification(db, cfg, n, raw)).toEqual({ ok: true, result: "rejected" });
    expect((await db.payment.findUniqueOrThrow({ where: { orderId } })).status).toBe("PENDING");
    expect(await db.enrolment.count()).toBe(0);
    const { badEvents } = await listPaymentsForAdmin(db, await makeUser(db, ["ACADEMY_ADMIN"]));
    expect(badEvents[0]?.error).toMatch(/Amount mismatch/);
  });

  it("an unknown order is recorded and ignored", async () => {
    const { n, raw } = signed("SMA-NOPE", 150000);
    expect(await applyNotification(db, cfg, n, raw)).toEqual({ ok: true, result: "rejected" });
    expect(await db.payment.count()).toBe(0);
  });

  it("cancelled or failed marks the payment; a later failure never undoes a success", async () => {
    const { course, student, plan } = await setup();
    const a = await startPayment(db, student, course.id, plan.id);
    const cancelled = signed(a.orderId, 150000, "-1", { payment_id: "111" });
    await applyNotification(db, cfg, cancelled.n, cancelled.raw);
    expect((await db.payment.findUniqueOrThrow({ where: { orderId: a.orderId } })).status).toBe("CANCELLED");

    const b = await startPayment(db, student, course.id, plan.id);
    const ok = signed(b.orderId, 150000);
    await applyNotification(db, cfg, ok.n, ok.raw);
    const late = signed(b.orderId, 150000, "-2", { payment_id: "999" });
    await applyNotification(db, cfg, late.n, late.raw);
    expect((await db.payment.findUniqueOrThrow({ where: { orderId: b.orderId } })).status).toBe("SUCCEEDED");
  });

  it("a chargeback suspends the paid access", async () => {
    const { course, student, plan } = await setup();
    const { orderId } = await startPayment(db, student, course.id, plan.id);
    const ok = signed(orderId, 150000);
    await applyNotification(db, cfg, ok.n, ok.raw);
    const cb = signed(orderId, 150000, "-3");
    await applyNotification(db, cfg, cb.n, cb.raw);
    expect((await db.payment.findUniqueOrThrow({ where: { orderId } })).status).toBe("CHARGEDBACK");
    expect((await db.enrolment.findFirstOrThrow()).status).toBe("SUSPENDED");
  });

  it("paying turns a pending manual request into an active enrolment", async () => {
    const { course, student, plan } = await setup();
    await db.enrolment.create({ data: { studentId: student.id, courseId: course.id, status: "PENDING", source: "MANUAL" } });
    const { orderId } = await startPayment(db, student, course.id, plan.id);
    const ok = signed(orderId, 150000);
    await applyNotification(db, cfg, ok.n, ok.raw);
    expect(await db.enrolment.findMany({ select: { status: true, source: true } })).toEqual([{ status: "ACTIVE", source: "SUBSCRIPTION" }]);
  });

  it("only staff with payments.read see the payment list", async () => {
    await expect(listPaymentsForAdmin(db, await makeUser(db, ["STUDENT"]))).rejects.toBeInstanceOf(ForbiddenError);
  });
});
