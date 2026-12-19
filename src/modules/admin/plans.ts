import { z } from "zod";
import type { PrismaClient } from "@/generated/prisma/client";
import { requirePermission, type Viewer } from "@/lib/auth/permissions";
import { AdminError, AdminNotFoundError } from "./errors";

/**
 * Fee plans shown on the public Fees page (and, from Stage 11, used for
 * PayHere checkout). Requires `pricing.manage`. Amounts are stored in cents
 * (amountMinor) so money is never a floating-point number.
 */

type Db = PrismaClient;

/** "1,500" or "1500.50" rupees → 150050 cents. */
export function parseRupees(input: string): number | null {
  const s = input.replace(/[,\s]/g, "").replace(/^(rs\.?|lkr)/i, "");
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(s)) return null;
  const [whole, frac = ""] = s.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}

const planSchema = z
  .object({
    name: z.string().trim().min(2, "Give the plan a name.").max(120),
    description: z
      .string()
      .trim()
      .max(500)
      .transform((s) => (s === "" ? null : s)),
    amount: z.string().transform((s, ctx) => {
      const v = parseRupees(s);
      if (v === null || v <= 0) {
        ctx.addIssue({ code: "custom", message: "Enter the fee in rupees, for example 1500." });
        return z.NEVER;
      }
      return v;
    }),
    interval: z.enum(["ONE_TIME", "WEEK", "MONTH", "YEAR"]),
    intervalCount: z.coerce.number().int().min(1).max(12),
    trialDays: z.coerce.number().int().min(0, "Trial days can't be negative.").max(60, "Use 60 trial days or fewer."),
    courseId: z
      .string()
      .transform((s) => (s === "" ? null : s))
      .pipe(z.string().uuid().nullable()),
    gradeId: z
      .string()
      .transform((s) => (s === "" ? null : s))
      .pipe(z.string().uuid().nullable()),
    medium: z
      .string()
      .transform((s) => (s === "" ? null : s))
      .pipe(z.enum(["SINHALA", "ENGLISH"]).nullable()),
  })
  .refine((p) => p.courseId || p.gradeId, { message: "Link the plan to a course or a grade.", path: ["courseId"] });
export type PlanInput = z.input<typeof planSchema>;

export async function listPlansForAdmin(db: Db, viewer: Viewer | null) {
  requirePermission(viewer, "pricing.manage");
  return db.plan.findMany({
    orderBy: [{ isActive: "desc" }, { grade: { level: "asc" } }, { amountMinor: "asc" }],
    select: {
      id: true,
      code: true,
      name: true,
      description: true,
      amountMinor: true,
      currency: true,
      interval: true,
      intervalCount: true,
      trialDays: true,
      isActive: true,
      medium: true,
      courseId: true,
      gradeId: true,
      course: { select: { title: true, status: true } },
      grade: { select: { name: true } },
      _count: { select: { subscriptions: true, payments: true } },
    },
  });
}

async function checkLinks(db: Db, d: { courseId: string | null; gradeId: string | null }) {
  if (d.courseId && !(await db.course.findUnique({ where: { id: d.courseId }, select: { id: true } }))) throw new AdminError("That course no longer exists.");
  if (d.gradeId && !(await db.grade.findUnique({ where: { id: d.gradeId }, select: { id: true } }))) throw new AdminError("That grade no longer exists.");
}

export async function createPlan(db: Db, viewer: Viewer | null, input: PlanInput) {
  requirePermission(viewer, "pricing.manage");
  const d = planSchema.parse(input);
  await checkLinks(db, d);
  const { amount, ...rest } = d;
  return db.$transaction(async (tx) => {
    const code = `plan-${globalThis.crypto.randomUUID().slice(0, 8)}`;
    const p = await tx.plan.create({ data: { ...rest, amountMinor: amount, currency: "LKR", code }, select: { id: true } });
    await tx.auditLog.create({ data: { actorId: viewer.id, action: "plan.create", entityType: "plan", entityId: p.id, after: { name: d.name, amountMinor: amount, interval: d.interval } } });
    return p;
  });
}

/**
 * Changes a plan. Once anyone has paid or subscribed on it, the price and
 * billing period are locked so records keep matching what was charged:
 * create a new plan and deactivate the old one instead.
 */
export async function updatePlan(db: Db, viewer: Viewer | null, id: string, input: PlanInput) {
  requirePermission(viewer, "pricing.manage");
  const d = planSchema.parse(input);
  const before = await db.plan.findUnique({
    where: { id },
    select: { name: true, amountMinor: true, interval: true, intervalCount: true, _count: { select: { subscriptions: true, payments: true } } },
  });
  if (!before) throw new AdminNotFoundError("Plan not found.");
  const used = before._count.subscriptions + before._count.payments > 0;
  if (used && (before.amountMinor !== d.amount || before.interval !== d.interval || before.intervalCount !== d.intervalCount)) {
    throw new AdminError("This plan already has payments, so its price and period can't change. Create a new plan and deactivate this one.");
  }
  await checkLinks(db, d);
  const { amount, ...rest } = d;
  await db.$transaction(async (tx) => {
    await tx.plan.update({ where: { id }, data: { ...rest, amountMinor: amount } });
    await tx.auditLog.create({
      data: { actorId: viewer.id, action: "plan.update", entityType: "plan", entityId: id, before: { name: before.name, amountMinor: before.amountMinor }, after: { name: d.name, amountMinor: amount } },
    });
  });
}

export async function setPlanActive(db: Db, viewer: Viewer | null, id: string, isActive: boolean) {
  requirePermission(viewer, "pricing.manage");
  const before = await db.plan.findUnique({ where: { id }, select: { isActive: true } });
  if (!before) throw new AdminNotFoundError("Plan not found.");
  if (before.isActive === isActive) return;
  await db.$transaction([
    db.plan.update({ where: { id }, data: { isActive } }),
    db.auditLog.create({ data: { actorId: viewer.id, action: isActive ? "plan.activate" : "plan.deactivate", entityType: "plan", entityId: id } }),
  ]);
}
