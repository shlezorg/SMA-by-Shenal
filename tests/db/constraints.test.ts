import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { makeCourseWithLesson, makeUser, resetDb, testDb, uniq } from "./helpers";

const db = testDb();
beforeEach(() => resetDb(db));
afterAll(() => db.$disconnect());

describe("schema integrity", () => {
  it("rejects duplicate emails", async () => {
    await db.user.create({ data: { name: "A", email: "same@example.test" } });
    await expect(db.user.create({ data: { name: "B", email: "same@example.test" } })).rejects.toThrow();
  });

  it("allows one enrolment per student per course", async () => {
    const { course } = await makeCourseWithLesson(db);
    const s = await makeUser(db, ["STUDENT"]);
    await db.enrolment.create({ data: { studentId: s.id, courseId: course.id, source: "MANUAL" } });
    await expect(
      db.enrolment.create({ data: { studentId: s.id, courseId: course.id, source: "MANUAL" } }),
    ).rejects.toThrow();
  });

  it("rejects a parent linked to themselves", async () => {
    const u = await makeUser(db, ["PARENT", "STUDENT"]);
    await expect(db.parentStudentLink.create({ data: { parentId: u.id, studentId: u.id } })).rejects.toThrow(
      /parent_student_links_not_self/,
    );
  });

  it("rejects a live class that ends before it starts", async () => {
    const { course } = await makeCourseWithLesson(db);
    const now = new Date();
    await expect(
      db.liveClass.create({
        data: { courseId: course.id, title: "Bad", startsAt: now, endsAt: new Date(now.getTime() - 1000) },
      }),
    ).rejects.toThrow(/live_classes_time_order/);
  });

  it("rejects zero or negative payment amounts", async () => {
    const s = await makeUser(db, ["STUDENT"]);
    await expect(
      db.payment.create({ data: { orderId: uniq("o"), studentId: s.id, amountMinor: 0, gateway: "PAYHERE" } }),
    ).rejects.toThrow(/payments_amount_positive/);
  });

  it("rejects duplicate gateway payment IDs (replayed notifications)", async () => {
    const s = await makeUser(db, ["STUDENT"]);
    const base = { studentId: s.id, amountMinor: 100000, gateway: "PAYHERE" as const, gatewayPaymentId: "320025" };
    await db.payment.create({ data: { ...base, orderId: uniq("o") } });
    await expect(db.payment.create({ data: { ...base, orderId: uniq("o") } })).rejects.toThrow();
  });

  it("stores each webhook notification once", async () => {
    const payload = { order_id: "x" };
    await db.paymentEvent.create({
      data: { gateway: "PAYHERE", dedupeKey: "k1", eventType: "2", payload, signatureValid: true },
    });
    await expect(
      db.paymentEvent.create({
        data: { gateway: "PAYHERE", dedupeKey: "k1", eventType: "2", payload, signatureValid: true },
      }),
    ).rejects.toThrow();
  });

  it("requires practice attempts to have no assessment and exam attempts to have one", async () => {
    const s = await makeUser(db, ["STUDENT"]);
    await expect(db.attempt.create({ data: { mode: "ASSESSMENT", studentId: s.id, seed: 1 } })).rejects.toThrow(
      /attempts_mode_target/,
    );
    await expect(db.attempt.create({ data: { mode: "PRACTICE", studentId: s.id, seed: 1 } })).resolves.toBeTruthy();
  });

  it("does not allow two attempts with the same number on one assessment", async () => {
    const { course } = await makeCourseWithLesson(db);
    const s = await makeUser(db, ["STUDENT"]);
    const a = await db.assessment.create({ data: { type: "QUIZ", title: "Q", courseId: course.id } });
    const data = { mode: "ASSESSMENT" as const, assessmentId: a.id, studentId: s.id, seed: 1, attemptNumber: 1 };
    await db.attempt.create({ data });
    await expect(db.attempt.create({ data })).rejects.toThrow();
  });

  it("does not delete a course that still has enrolments", async () => {
    const { course } = await makeCourseWithLesson(db);
    const s = await makeUser(db, ["STUDENT"]);
    await db.enrolment.create({ data: { studentId: s.id, courseId: course.id, source: "MANUAL" } });
    await expect(db.course.delete({ where: { id: course.id } })).rejects.toThrow();
  });

  it("removes a deleted user's sessions, roles and progress", async () => {
    const { lesson } = await makeCourseWithLesson(db);
    const s = await makeUser(db, ["STUDENT"]);
    await db.session.create({ data: { userId: s.id, token: uniq("t"), expiresAt: new Date(Date.now() + 1e6) } });
    await db.lessonProgress.create({ data: { studentId: s.id, lessonId: lesson.id } });
    await db.user.delete({ where: { id: s.id } });
    expect(await db.session.count({ where: { userId: s.id } })).toBe(0);
    expect(await db.userRole.count({ where: { userId: s.id } })).toBe(0);
    expect(await db.lessonProgress.count({ where: { studentId: s.id } })).toBe(0);
  });
});

describe("audit log", () => {
  it("is append-only", async () => {
    const log = await db.auditLog.create({ data: { action: "user.suspend", entityType: "user", entityId: "x" } });
    await expect(db.auditLog.update({ where: { id: log.id }, data: { action: "edited" } })).rejects.toThrow(
      /append-only/,
    );
    await expect(db.auditLog.delete({ where: { id: log.id } })).rejects.toThrow(/append-only/);
  });

  it("keeps the entry when the acting user is deleted, clearing only the actor", async () => {
    const admin = await makeUser(db, ["ACADEMY_ADMIN"]);
    const log = await db.auditLog.create({
      data: { actorId: admin.id, action: "payment.verify", entityType: "payment", entityId: "p1" },
    });
    await db.user.delete({ where: { id: admin.id } });
    const after = await db.auditLog.findUniqueOrThrow({ where: { id: log.id } });
    expect(after.actorId).toBeNull();
    expect(after.action).toBe("payment.verify");
  });
});
