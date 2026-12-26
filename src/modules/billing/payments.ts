import { randomBytes } from "node:crypto";
import type { PrismaClient } from "@/generated/prisma/client";
import { Prisma } from "@/generated/prisma/client";
import type { BillingInterval } from "@/generated/prisma/enums";
import { requirePermission, type Viewer } from "@/lib/auth/permissions";
import {
  checkoutForm,
  formatAmount,
  methodOf,
  outcomeOf,
  verifyNotification,
  type PayHereConfig,
  type PayHereNotification,
} from "./payhere";

type Db = PrismaClient;

export class PaymentError extends Error {
  readonly status = 400;
}

const publishedCourse = { status: "PUBLISHED" as const, grade: { isActive: true } };

/** End of a paid period. One-time plans never expire, so they get no end date. */
export function periodEnd(from: Date, interval: BillingInterval, count: number): Date | null {
  if (interval === "ONE_TIME") return null;
  const d = new Date(from);
  if (interval === "WEEK") d.setUTCDate(d.getUTCDate() + 7 * count);
  else if (interval === "MONTH") {
    // Jan 31 + 1 month is the last day of February, not March 3.
    const day = d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + count);
    const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    d.setUTCDate(Math.min(day, last));
  } else d.setUTCFullYear(d.getUTCFullYear() + count);
  return d;
}

const LIFETIME_YEARS = 100;

function newOrderId(now: Date) {
  return `SMA-${now.toISOString().slice(2, 10).replace(/-/g, "")}-${randomBytes(5).toString("hex").toUpperCase()}`;
}

/** Plans a student may pay for to open this course. */
export async function plansForCourse(db: Db, courseId: string) {
  const course = await db.course.findFirst({ where: { id: courseId, ...publishedCourse }, select: { gradeId: true, medium: true, isFree: true } });
  if (!course || course.isFree) return [];
  return db.plan.findMany({
    where: {
      isActive: true,
      OR: [
        { courseId },
        { courseId: null, gradeId: course.gradeId, OR: [{ medium: null }, { medium: course.medium }] },
      ],
    },
    orderBy: { amountMinor: "asc" },
    select: { id: true, name: true, description: true, amountMinor: true, currency: true, interval: true, intervalCount: true },
  });
}

/**
 * Creates the PENDING payment that the checkout page then sends to PayHere.
 * Nothing is granted until PayHere's signed notification arrives.
 */
export async function startPayment(db: Db, viewer: Viewer | null, courseId: string, planId: string, now = new Date()) {
  requirePermission(viewer, "learn.access");
  const plan = (await plansForCourse(db, courseId)).find((p) => p.id === planId);
  if (!plan) throw new PaymentError("That fee option is not available for this course.");
  if (plan.currency !== "LKR") throw new PaymentError("Online payment is available for Sri Lankan rupee fees only.");

  const existing = await db.enrolment.findUnique({
    where: { studentId_courseId: { studentId: viewer.id, courseId } },
    select: { status: true, endsAt: true },
  });
  if (existing?.status === "SUSPENDED") throw new PaymentError("Your access to this course is paused. Please contact the academy.");
  if (existing?.status === "ACTIVE" && !existing.endsAt) throw new PaymentError("You already have open-ended access to this course.");

  const payment = await db.payment.create({
    data: {
      orderId: newOrderId(now),
      studentId: viewer.id,
      planId: plan.id,
      courseId,
      amountMinor: plan.amountMinor,
      currency: plan.currency,
      gateway: "PAYHERE",
    },
    select: { id: true, orderId: true },
  });
  await db.auditLog.create({
    data: { actorId: viewer.id, action: "payment.start", entityType: "payment", entityId: payment.id, after: { orderId: payment.orderId, planId, courseId } },
  });
  return payment;
}

/** What the checkout page needs; only the student who started it, only while it is unpaid. */
export async function getCheckout(
  db: Db,
  viewer: Viewer | null,
  orderId: string,
  cfg: PayHereConfig,
  urls: { base: string },
) {
  requirePermission(viewer, "learn.access");
  const p = await db.payment.findUnique({
    where: { orderId },
    select: {
      studentId: true,
      status: true,
      amountMinor: true,
      currency: true,
      plan: { select: { name: true } },
      course: { select: { title: true, slug: true } },
      student: { select: { name: true, email: true, studentProfile: { select: { guardianPhone: true } } } },
    },
  });
  if (!p || p.studentId !== viewer.id) throw new PaymentError("Payment not found.");
  if (p.status !== "PENDING") throw new PaymentError("This payment has already been handled.");
  const [first, ...rest] = p.student.name.trim().split(/\s+/);
  return {
    course: p.course,
    planName: p.plan?.name ?? "",
    amountMinor: p.amountMinor,
    currency: p.currency,
    form: checkoutForm(cfg, {
      orderId,
      items: `${p.course?.title ?? "Course"} - ${p.plan?.name ?? "Fee"}`,
      amountMinor: p.amountMinor,
      currency: p.currency,
      firstName: first ?? "Student",
      lastName: rest.join(" ") || "-",
      email: p.student.email,
      phone: p.student.studentProfile?.guardianPhone ?? "0000000000",
      returnUrl: `${urls.base}/student/payments/${orderId}`,
      cancelUrl: `${urls.base}/student/payments/${orderId}`,
      notifyUrl: `${urls.base}/api/payhere/notify`,
    }),
  };
}

export type NotifyResult =
  | { ok: false; reason: "bad-signature" }
  | { ok: true; result: "paid" | "duplicate" | "recorded" | "rejected" };

const SECRET_FIELDS = /^(card_|md5sig$)/;

/**
 * Handles PayHere's server-to-server notification. The raw message is stored
 * first; the payment is changed only when the signature verifies, the order is
 * ours, and the amount and currency match what we asked PayHere to charge.
 * Safe to call repeatedly with the same message.
 */
export async function applyNotification(db: Db, cfg: PayHereConfig, n: PayHereNotification, raw: Record<string, string>, now = new Date()): Promise<NotifyResult> {
  const signatureValid = verifyNotification(cfg, n);
  const payload = Object.fromEntries(Object.entries(raw).filter(([k]) => !SECRET_FIELDS.test(k)));
  const payment = await db.payment.findUnique({ where: { orderId: n.order_id }, select: { id: true } });
  const dedupeKey = `payhere:${n.order_id}:${n.payment_id}:${n.status_code}`;

  let eventId: string;
  try {
    const ev = await db.paymentEvent.create({
      data: { gateway: "PAYHERE", dedupeKey, eventType: `status_code:${n.status_code}`, paymentId: payment?.id ?? null, payload, signatureValid },
      select: { id: true },
    });
    eventId = ev.id;
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return signatureValid ? { ok: true, result: "duplicate" } : { ok: false, reason: "bad-signature" };
    throw e;
  }
  if (!signatureValid) {
    await db.paymentEvent.update({ where: { id: eventId }, data: { error: "Signature did not verify", processedAt: now } });
    return { ok: false, reason: "bad-signature" };
  }

  const reject = async (error: string) => {
    await db.paymentEvent.update({ where: { id: eventId }, data: { error, processedAt: now } });
    return { ok: true, result: "rejected" } as const;
  };
  if (!payment) return reject("Unknown order id");
  const outcome = outcomeOf(n.status_code);
  if (!outcome) return reject(`Unknown status code ${n.status_code}`);

  const result = await db.$transaction(async (tx) => {
    const p = await tx.payment.findUniqueOrThrow({
      where: { id: payment.id },
      select: {
        id: true, status: true, studentId: true, courseId: true, amountMinor: true, currency: true,
        plan: { select: { id: true, interval: true, intervalCount: true } },
        course: { select: { title: true, slug: true } },
      },
    });
    const notify = (title: string, body: string, link: string) =>
      tx.notification.create({ data: { userId: p.studentId, type: "PAYMENT", title, body, link } });
    const done = (error?: string) => tx.paymentEvent.update({ where: { id: eventId }, data: { processedAt: now, error: error ?? null } });

    if (n.payhere_amount !== formatAmount(p.amountMinor) || n.payhere_currency !== p.currency) {
      await done(`Amount mismatch: expected ${formatAmount(p.amountMinor)} ${p.currency}, got ${n.payhere_amount} ${n.payhere_currency}`);
      return "rejected" as const;
    }

    if (outcome === "PENDING") {
      await done();
      return "recorded" as const;
    }
    if (outcome === "FAILED" || outcome === "CANCELLED") {
      // A late failure never undoes a payment that already succeeded.
      await tx.payment.updateMany({ where: { id: p.id, status: "PENDING" }, data: { status: outcome, gatewayPaymentId: n.payment_id } });
      await done();
      return "recorded" as const;
    }
    if (outcome === "CHARGEDBACK") {
      const claimed = await tx.payment.updateMany({ where: { id: p.id, status: { in: ["SUCCEEDED", "PARTIALLY_REFUNDED"] } }, data: { status: "CHARGEDBACK" } });
      if (claimed.count > 0 && p.courseId) {
        await tx.enrolment.updateMany({ where: { studentId: p.studentId, courseId: p.courseId, status: "ACTIVE", source: "SUBSCRIPTION" }, data: { status: "SUSPENDED" } });
        await tx.auditLog.create({ data: { actorId: null, action: "payment.chargeback", entityType: "payment", entityId: p.id } });
      }
      await done();
      return "recorded" as const;
    }

    // SUCCEEDED: claim the payment so a duplicate delivery cannot pay twice.
    const claimed = await tx.payment.updateMany({
      where: { id: p.id, status: { in: ["PENDING", "FAILED", "CANCELLED"] } },
      data: { status: "SUCCEEDED", paidAt: now, gatewayPaymentId: n.payment_id, method: methodOf(n.method) },
    });
    if (claimed.count === 0) {
      await done();
      return "duplicate" as const;
    }
    if (p.courseId && p.plan) {
      const current = await tx.enrolment.findUnique({
        where: { studentId_courseId: { studentId: p.studentId, courseId: p.courseId } },
        select: { id: true, status: true, endsAt: true },
      });
      // Renewing early adds the new period after the current one instead of wasting days.
      const from = current?.status === "ACTIVE" && current.endsAt && current.endsAt > now ? current.endsAt : now;
      const end = periodEnd(from, p.plan.interval, p.plan.intervalCount);
      const sub = await tx.subscription.create({
        data: {
          studentId: p.studentId,
          planId: p.plan.id,
          status: "ACTIVE",
          gateway: "PAYHERE",
          currentPeriodStart: from,
          currentPeriodEnd: end ?? periodEnd(from, "YEAR", LIFETIME_YEARS)!,
        },
        select: { id: true },
      });
      await tx.payment.update({ where: { id: p.id }, data: { subscriptionId: sub.id } });
      const keepOpen = current?.status === "ACTIVE" && !current.endsAt;
      const data = { status: "ACTIVE" as const, source: "SUBSCRIPTION" as const, subscriptionId: sub.id, startsAt: now, endsAt: keepOpen ? null : end };
      if (current) await tx.enrolment.update({ where: { id: current.id }, data: current.status === "ACTIVE" ? { ...data, startsAt: undefined } : data });
      else await tx.enrolment.create({ data: { ...data, studentId: p.studentId, courseId: p.courseId } });
    }
    await notify(
      "Payment received",
      p.course ? `Thank you. You can now study ${p.course.title}.` : "Thank you. Your payment was received.",
      p.course ? `/student/courses/${p.course.slug}` : "/student/payments",
    );
    await tx.auditLog.create({ data: { actorId: null, action: "payment.succeeded", entityType: "payment", entityId: p.id, after: { orderId: n.order_id, gatewayPaymentId: n.payment_id } } });
    await done();
    return "paid" as const;
  });
  return { ok: true, result };
}

export async function getMyPayment(db: Db, viewer: Viewer | null, orderId: string) {
  requirePermission(viewer, "learn.access");
  const p = await db.payment.findUnique({
    where: { orderId },
    select: { studentId: true, orderId: true, status: true, amountMinor: true, currency: true, paidAt: true, createdAt: true, plan: { select: { name: true } }, course: { select: { title: true, slug: true } } },
  });
  if (!p || p.studentId !== viewer.id) throw new PaymentError("Payment not found.");
  return p;
}

export async function listMyPayments(db: Db, viewer: Viewer | null) {
  requirePermission(viewer, "learn.access");
  return db.payment.findMany({
    where: { studentId: viewer.id },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: { orderId: true, status: true, amountMinor: true, currency: true, paidAt: true, createdAt: true, plan: { select: { name: true } }, course: { select: { title: true } } },
  });
}

export async function listPaymentsForAdmin(db: Db, viewer: Viewer | null) {
  requirePermission(viewer, "payments.read");
  const [payments, badEvents] = await Promise.all([
    db.payment.findMany({
      orderBy: { createdAt: "desc" },
      take: 200,
      select: {
        id: true, orderId: true, status: true, amountMinor: true, currency: true, gateway: true, method: true, gatewayPaymentId: true, paidAt: true, createdAt: true,
        student: { select: { id: true, name: true } },
        plan: { select: { name: true } },
        course: { select: { title: true } },
      },
    }),
    db.paymentEvent.findMany({
      where: { OR: [{ error: { not: null } }, { signatureValid: false }] },
      orderBy: { receivedAt: "desc" },
      take: 20,
      select: { id: true, receivedAt: true, eventType: true, error: true, signatureValid: true, payment: { select: { orderId: true } } },
    }),
  ]);
  return { payments, badEvents };
}
