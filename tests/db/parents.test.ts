import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { ForbiddenError } from "@/lib/auth/permissions";
import { getAuth } from "@/lib/auth/server";
import {
  decideParentLink,
  getChildOverview,
  listLinksForUser,
  listMyChildren,
  listPendingParentLinks,
  registerParent,
  requestChildLink,
  revokeParentLink,
} from "@/modules/accounts/parents";
import { makeCourseWithLesson, makeUser, resetDb, testDb, uniq } from "./helpers";

const db = testDb();
beforeEach(() => resetDb(db));
afterAll(() => db.$disconnect());

const signUp = async (b: { name: string; email: string; password: string }) => {
  const res = await getAuth().api.signUpEmail({ body: b });
  return { userId: res.user.id };
};

async function student(name = "Nimali Perera", code = "SMA-26-AB12C", guardian: { name?: string; phone?: string; email?: string } = {}) {
  const u = await db.user.create({
    data: { name, email: `${uniq("s")}@example.test`, status: "ACTIVE", roles: { create: [{ role: "STUDENT" }] } },
  });
  await db.studentProfile.create({
    data: { userId: u.id, studentCode: code, guardianName: guardian.name, guardianPhone: guardian.phone, guardianEmail: guardian.email },
  });
  return { id: u.id, status: "ACTIVE" as const, roles: ["STUDENT" as const] };
}

const parentInput = (extra: object = {}) => ({
  name: "Sunil Perera",
  email: `${uniq("p")}@example.test`,
  phone: "0771234567",
  password: "correct horse 42",
  confirmPassword: "correct horse 42",
  studentCode: "sma-26-ab12c",
  studentName: "nimali",
  relationship: "FATHER",
  acceptTerms: true,
  ...extra,
});

async function activeParent() {
  return makeUser(db, ["PARENT"]);
}

describe("parent registration", () => {
  it("creates a PENDING parent with a PENDING link, consent and audit entry when code and name match", async () => {
    const s = await student("Nimali Perera", "SMA-26-AB12C", { phone: "+94 77 123 4567", name: "Sunil Perera" });
    const res = await registerParent(db, signUp, parentInput(), { ipAddress: "203.0.113.9" });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const u = await db.user.findUniqueOrThrow({ where: { id: res.userId }, include: { roles: true, parentProfile: true } });
    expect(u.status).toBe("PENDING");
    expect(u.roles.map((r) => r.role)).toEqual(["PARENT"]);
    expect(u.parentProfile?.phone).toBe("0771234567");
    const link = await db.parentStudentLink.findFirstOrThrow({ where: { parentId: u.id } });
    expect(link).toMatchObject({ studentId: s.id, status: "PENDING", relationship: "FATHER" });
    expect(await db.consentRecord.count({ where: { subjectId: u.id } })).toBe(2);
    expect(await db.auditLog.count({ where: { action: "user.register", entityId: u.id } })).toBe(1);

    const admin = await makeUser(db, ["ACADEMY_ADMIN"]);
    const [pending] = await listPendingParentLinks(db, admin);
    expect(pending?.matches).toEqual({ email: null, phone: true, name: true });
  });

  it("rejects a wrong code or a wrong name without creating an account", async () => {
    await student();
    const wrongName = await registerParent(db, signUp, parentInput({ studentName: "Kasun" }));
    const wrongCode = await registerParent(db, signUp, parentInput({ studentCode: "SMA-26-ZZZZZ" }));
    const badFormat = await registerParent(db, signUp, parentInput({ studentCode: "12345" }));
    for (const r of [wrongName, wrongCode, badFormat]) expect(r.ok).toBe(false);
    expect(wrongName.ok === false && wrongName.errors.studentCode).toMatch(/couldn't match/);
    expect(await db.user.count({ where: { roles: { some: { role: "PARENT" } } } })).toBe(0);
  });

  it("does not match a deactivated student", async () => {
    const s = await student();
    await db.user.update({ where: { id: s.id }, data: { status: "DEACTIVATED" } });
    expect((await registerParent(db, signUp, parentInput())).ok).toBe(false);
  });
});

describe("academy review", () => {
  it("approving activates the parent and lets them see the child; nobody else can", async () => {
    const s = await student();
    const res = await registerParent(db, signUp, parentInput());
    if (!res.ok) throw new Error("registration failed");
    const parent = { id: res.userId, status: "ACTIVE" as const, roles: ["PARENT" as const] };
    const admin = await makeUser(db, ["ACADEMY_ADMIN"]);
    const teacher = await makeUser(db, ["TEACHER"]);
    const [link] = await listPendingParentLinks(db, admin);

    expect(await getChildOverview(db, parent, s.id)).toBeNull();
    await expect(listPendingParentLinks(db, teacher)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(decideParentLink(db, teacher, link!.id, "approve")).rejects.toBeInstanceOf(ForbiddenError);

    expect(await decideParentLink(db, admin, link!.id, "approve")).toEqual({ changed: true });
    expect(await decideParentLink(db, admin, link!.id, "reject")).toEqual({ changed: false });
    expect((await db.user.findUniqueOrThrow({ where: { id: parent.id } })).status).toBe("ACTIVE");
    expect(await db.notification.count({ where: { userId: parent.id } })).toBe(1);
    expect(await db.auditLog.count({ where: { action: "parentLink.approve", actorId: admin.id } })).toBe(1);

    const overview = await getChildOverview(db, parent, s.id);
    expect(overview?.name).toBe("Nimali Perera");
    const other = await student("Kasun Silva", "SMA-26-XY34Z");
    expect(await getChildOverview(db, parent, other.id)).toBeNull();
    const stranger = await activeParent();
    expect(await getChildOverview(db, stranger, s.id)).toBeNull();
    expect((await listMyChildren(db, parent)).children.map((c) => c.id)).toEqual([s.id]);
  });

  it("rejecting the only link deactivates a pending parent and ends their sessions", async () => {
    await student();
    const res = await registerParent(db, signUp, parentInput());
    if (!res.ok) throw new Error("registration failed");
    await db.session.create({ data: { userId: res.userId, token: uniq("t"), expiresAt: new Date(Date.now() + 1e7) } });
    const admin = await makeUser(db, ["SUPER_ADMIN"]);
    const [link] = await listPendingParentLinks(db, admin);
    await decideParentLink(db, admin, link!.id, "reject");
    expect((await db.user.findUniqueOrThrow({ where: { id: res.userId } })).status).toBe("DEACTIVATED");
    expect(await db.session.count({ where: { userId: res.userId } })).toBe(0);
    expect((await db.parentStudentLink.findUniqueOrThrow({ where: { id: link!.id } })).status).toBe("REVOKED");
  });

  it("an admin can't decide on a link to their own account", async () => {
    const s = await student();
    const admin = await db.user.create({ data: { name: "Admin Parent", email: `${uniq("a")}@example.test`, status: "ACTIVE", roles: { create: [{ role: "ACADEMY_ADMIN" }, { role: "PARENT" }] } } });
    const link = await db.parentStudentLink.create({ data: { parentId: admin.id, studentId: s.id, relationship: "MOTHER" } });
    await expect(decideParentLink(db, { id: admin.id, status: "ACTIVE", roles: ["ACADEMY_ADMIN", "PARENT"] }, link.id, "approve")).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("revoking an approved link removes access at once", async () => {
    const s = await student();
    const parent = await activeParent();
    const admin = await makeUser(db, ["ACADEMY_ADMIN"]);
    const link = await db.parentStudentLink.create({ data: { parentId: parent.id, studentId: s.id, relationship: "MOTHER", status: "ACTIVE" } });
    expect(await getChildOverview(db, parent, s.id)).not.toBeNull();
    expect((await listLinksForUser(db, admin, s.id)).map((l) => l.id)).toEqual([link.id]);
    expect(await listLinksForUser(db, parent, s.id)).toEqual([]);
    await revokeParentLink(db, admin, link.id);
    expect(await getChildOverview(db, parent, s.id)).toBeNull();
    expect(await db.auditLog.count({ where: { action: "parentLink.revoke" } })).toBe(1);
  });
});

describe("linking another child", () => {
  it("an active parent can ask once; duplicates and non-parents are refused", async () => {
    const s = await student("Kasun Silva", "SMA-26-XY34Z");
    const parent = await activeParent();
    const input = { studentCode: "SMA-26-XY34Z", studentName: "Kasun Silva", relationship: "MOTHER" as const };
    expect(await requestChildLink(db, parent, input)).toEqual({ ok: true });
    expect(await requestChildLink(db, parent, input)).toMatchObject({ ok: false, error: expect.stringMatching(/already asked/) });
    expect(await requestChildLink(db, parent, { ...input, studentName: "Nimali" })).toMatchObject({ ok: false });
    const stu = await makeUser(db, ["STUDENT"]);
    await expect(requestChildLink(db, stu, input)).rejects.toBeInstanceOf(ForbiddenError);
    const pending = await listMyChildren(db, parent);
    expect(pending.pending.map((p) => p.name)).toEqual(["Kasun Silva"]);
    expect(pending.children).toEqual([]);

    // A rejected link can be asked for again.
    await db.parentStudentLink.updateMany({ where: { studentId: s.id }, data: { status: "REVOKED" } });
    expect(await requestChildLink(db, parent, input)).toEqual({ ok: true });
  });
});

describe("child overview", () => {
  it("shows real course progress and recent study, nothing more", async () => {
    const s = await student();
    const parent = await activeParent();
    await db.parentStudentLink.create({ data: { parentId: parent.id, studentId: s.id, relationship: "FATHER", status: "ACTIVE" } });
    const c = await makeCourseWithLesson(db);
    const draft = await db.lesson.create({ data: { topicId: c.topic.id, title: "Draft", status: "DRAFT" } });
    await db.enrolment.create({ data: { studentId: s.id, courseId: c.course.id, status: "ACTIVE", source: "MANUAL" } });
    await db.lessonProgress.create({ data: { studentId: s.id, lessonId: c.lesson.id, status: "COMPLETED", completedAt: new Date() } });
    await db.lessonProgress.create({ data: { studentId: s.id, lessonId: draft.id, status: "IN_PROGRESS" } });

    const o = await getChildOverview(db, parent, s.id);
    expect(o?.courses).toHaveLength(1);
    expect(o?.courses[0]).toMatchObject({ totalLessons: 1, completed: 1, hasAccess: true });
    expect(o?.completedLast14Days).toBe(1);
    expect(Object.keys(o!).sort()).toEqual(["accountStatus", "completedLast14Days", "courses", "grade", "id", "name", "recent", "studentCode"]);
  });
});
