import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { ForbiddenError } from "@/lib/auth/permissions";
import { requestEnrolment } from "@/modules/learning/enrolment";
import { getStudentLesson } from "@/modules/learning/lessons";
import { listPublishedCourses, listActivePlans } from "@/modules/public/catalogue";
import {
  assignTeacher,
  createCourse,
  createGrade,
  deleteCourse,
  getCourseForAdmin,
  listCoursesForAdmin,
  removeTeacher,
  setCourseStatus,
  updateCourse,
  updateGrade,
} from "@/modules/admin/academics";
import { AdminError } from "@/modules/admin/errors";
import { createPlan, setPlanActive, updatePlan } from "@/modules/admin/plans";
import {
  createStaffAccount,
  enrolStudent,
  getUserForAdmin,
  grantRole,
  listAuditLog,
  listUsers,
  revokeRole,
  setEnrolmentStatus,
  setUserStatus,
  updateStudentProfile,
} from "@/modules/admin/users";
import { listManagedCourses } from "@/modules/teaching/content";
import { makeCourseWithLesson, makeUser, resetDb, testDb } from "./helpers";

const db = testDb();
beforeEach(() => resetDb(db));
afterAll(() => db.$disconnect());

async function grade(level = 9) {
  return db.grade.upsert({ where: { level }, update: {}, create: { level, name: `Grade ${level}` } });
}
const courseInput = (gradeId: string, extra: object = {}) => ({
  title: "Grade 9 Mathematics",
  slug: "",
  gradeId,
  medium: "SINHALA" as const,
  summary: "",
  description: "",
  isFree: false,
  ...extra,
});

describe("grades and courses", () => {
  it("only admins manage grades and courses; every change is audited", async () => {
    const admin = await makeUser(db, ["ACADEMY_ADMIN"]);
    const teacher = await makeUser(db, ["TEACHER"]);
    await expect(createGrade(db, teacher, { level: "9", name: "Grade 9" })).rejects.toBeInstanceOf(ForbiddenError);
    const g = await createGrade(db, admin, { level: "9", name: "Grade 9" });
    await expect(createGrade(db, admin, { level: "9", name: "Again" })).rejects.toBeInstanceOf(AdminError);
    await updateGrade(db, admin, g.id, { name: "Grade 9 (O/L)", isActive: false });
    expect(await db.grade.findUniqueOrThrow({ where: { id: g.id } })).toMatchObject({ name: "Grade 9 (O/L)", isActive: false });

    await expect(createCourse(db, teacher, courseInput(g.id))).rejects.toBeInstanceOf(ForbiddenError);
    const a = await createCourse(db, admin, courseInput(g.id));
    const b = await createCourse(db, admin, courseInput(g.id));
    expect(a.slug).toBe("grade-9-mathematics");
    expect(b.slug).toBe("grade-9-mathematics-2");
    expect((await db.course.findUniqueOrThrow({ where: { id: a.id } })).status).toBe("DRAFT");
    await expect(updateCourse(db, admin, b.id, courseInput(g.id, { slug: "grade-9-mathematics" }))).rejects.toThrow(/already uses/);
    await expect(createCourse(db, admin, courseInput(g.id, { slug: "Bad Slug!" }))).rejects.toThrow(/lowercase/);
    expect(await db.auditLog.count({ where: { action: { in: ["grade.create", "grade.update", "course.create"] } } })).toBe(4);
  });

  it("publishing makes a course public and joinable; archiving hides it", async () => {
    const admin = await makeUser(db, ["SUPER_ADMIN"]);
    const g = await grade();
    const { id } = await createCourse(db, admin, courseInput(g.id, { isFree: true }));
    expect(await listPublishedCourses(db)).toHaveLength(0);
    await setCourseStatus(db, admin, id, "PUBLISHED");
    expect((await listPublishedCourses(db)).map((c) => c.id)).toEqual([id]);
    const c = await db.course.findUniqueOrThrow({ where: { id } });
    expect(c.publishedAt).not.toBeNull();
    const student = await makeUser(db, ["STUDENT"]);
    expect((await requestEnrolment(db, student, id)).status).toBe("ACTIVE");
    await setCourseStatus(db, admin, id, "ARCHIVED");
    expect(await listPublishedCourses(db)).toHaveLength(0);
    await expect(deleteCourse(db, admin, id)).rejects.toBeInstanceOf(AdminError);
  });

  it("deletes only empty drafts", async () => {
    const admin = await makeUser(db, ["ACADEMY_ADMIN"]);
    const g = await grade();
    const { id } = await createCourse(db, admin, courseInput(g.id));
    await deleteCourse(db, admin, id);
    expect(await db.course.count()).toBe(0);
    const withContent = await makeCourseWithLesson(db, { coursePublished: false });
    await expect(deleteCourse(db, admin, withContent.course.id)).rejects.toThrow(/empty draft/);
  });

  it("assigns teachers, who then see and edit the course; removing them takes access away", async () => {
    const admin = await makeUser(db, ["ACADEMY_ADMIN"]);
    const teacher = await makeUser(db, ["TEACHER"]);
    const student = await makeUser(db, ["STUDENT"]);
    const { course } = await makeCourseWithLesson(db);
    await expect(assignTeacher(db, admin, course.id, student.id, "LEAD")).rejects.toThrow(/Teacher role/);
    await expect(assignTeacher(db, teacher, course.id, teacher.id, "LEAD")).rejects.toBeInstanceOf(ForbiddenError);
    await assignTeacher(db, admin, course.id, teacher.id, "LEAD");
    await assignTeacher(db, admin, course.id, teacher.id, "ASSISTANT"); // changes the role, no duplicate
    expect((await getCourseForAdmin(db, admin, course.id)).teachers).toMatchObject([{ role: "ASSISTANT", teacher: { id: teacher.id } }]);
    expect((await listManagedCourses(db, teacher)).map((c) => c.id)).toEqual([course.id]);
    expect((await listCoursesForAdmin(db, admin))[0]!.teachers).toHaveLength(1);
    await removeTeacher(db, admin, course.id, teacher.id);
    expect(await listManagedCourses(db, teacher)).toEqual([]);
  });
});

describe("fee plans", () => {
  it("creates plans in rupees, shows active ones publicly and locks paid prices", async () => {
    const admin = await makeUser(db, ["ACADEMY_ADMIN"]);
    const teacher = await makeUser(db, ["TEACHER"]);
    const { course, grade: g } = await makeCourseWithLesson(db);
    const input = { name: "Monthly", description: "", amount: "1,500", interval: "MONTH" as const, intervalCount: "1", trialDays: "0", courseId: course.id, gradeId: g.id, medium: "" };
    await expect(createPlan(db, teacher, input)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(createPlan(db, admin, { ...input, amount: "abc" })).rejects.toThrow(/rupees/);
    await expect(createPlan(db, admin, { ...input, courseId: "", gradeId: "" })).rejects.toThrow(/course or a grade/);
    const p = await createPlan(db, admin, input);
    const [pub] = await listActivePlans(db);
    expect(pub).toMatchObject({ id: p.id, amountMinor: 150000, currency: "LKR", interval: "MONTH" });

    await updatePlan(db, admin, p.id, { ...input, amount: "1750.50" });
    expect((await db.plan.findUniqueOrThrow({ where: { id: p.id } })).amountMinor).toBe(175050);

    const student = await makeUser(db, ["STUDENT"]);
    await db.payment.create({ data: { orderId: "order-1", studentId: student.id, planId: p.id, amountMinor: 175050, gateway: "PAYHERE" } });
    await expect(updatePlan(db, admin, p.id, { ...input, amount: "2000" })).rejects.toThrow(/can't change/);
    await updatePlan(db, admin, p.id, { ...input, amount: "1750.50", name: "Monthly fee" });

    await setPlanActive(db, admin, p.id, false);
    expect(await listActivePlans(db)).toEqual([]);
  });
});

describe("accounts", () => {
  it("academy admins manage teachers but not admins; nobody changes their own account", async () => {
    const academyAdmin = await makeUser(db, ["ACADEMY_ADMIN"]);
    const otherAdmin = await makeUser(db, ["ACADEMY_ADMIN"]);
    const superAdmin = await makeUser(db, ["SUPER_ADMIN"]);
    const student = await makeUser(db, ["STUDENT"]);

    const t = await createStaffAccount(db, academyAdmin, { name: "New Teacher", email: "  New.Teacher@Example.test ", role: "TEACHER" });
    expect(t.email).toBe("new.teacher@example.test");
    expect(await db.teacherProfile.count({ where: { userId: t.id } })).toBe(1);
    expect(await db.account.count({ where: { userId: t.id } })).toBe(0); // no password until they choose one
    await expect(createStaffAccount(db, academyAdmin, { name: "X Y", email: "new.teacher@example.test", role: "TEACHER" })).rejects.toBeInstanceOf(AdminError);
    await expect(createStaffAccount(db, academyAdmin, { name: "Admin Two", email: "a2@example.test", role: "ACADEMY_ADMIN" })).rejects.toBeInstanceOf(ForbiddenError);
    await createStaffAccount(db, superAdmin, { name: "Admin Two", email: "a2@example.test", role: "ACADEMY_ADMIN" });

    await expect(grantRole(db, academyAdmin, student.id, "ACADEMY_ADMIN")).rejects.toBeInstanceOf(ForbiddenError);
    await expect(setUserStatus(db, academyAdmin, otherAdmin.id, "SUSPENDED")).rejects.toBeInstanceOf(ForbiddenError);
    await expect(setUserStatus(db, academyAdmin, academyAdmin.id, "SUSPENDED")).rejects.toBeInstanceOf(ForbiddenError);
    await expect(grantRole(db, superAdmin, superAdmin.id, "TEACHER")).rejects.toBeInstanceOf(ForbiddenError);

    await grantRole(db, academyAdmin, student.id, "TEACHER");
    expect((await getUserForAdmin(db, academyAdmin, student.id)).roles.map((r) => r.role).sort()).toEqual(["STUDENT", "TEACHER"]);
    const { course } = await makeCourseWithLesson(db);
    await assignTeacher(db, academyAdmin, course.id, student.id, "LEAD");
    await revokeRole(db, academyAdmin, student.id, "TEACHER");
    expect(await db.courseTeacher.count()).toBe(0);
    await expect(revokeRole(db, academyAdmin, t.id, "TEACHER")).rejects.toThrow(/at least one role/);
    expect(await db.auditLog.count({ where: { action: { in: ["role.grant", "role.revoke", "user.create.staff"] } } })).toBe(4);
  });

  it("suspending signs the person out and blocks access; the last super admin is protected", async () => {
    const superAdmin = await makeUser(db, ["SUPER_ADMIN"]);
    const second = await makeUser(db, ["SUPER_ADMIN"]);
    const { course, lesson } = await makeCourseWithLesson(db);
    const student = await makeUser(db, ["STUDENT"]);
    await db.enrolment.create({ data: { studentId: student.id, courseId: course.id, status: "ACTIVE", source: "MANUAL" } });
    await db.session.create({ data: { userId: student.id, token: "tok-1", expiresAt: new Date(Date.now() + 1e6) } });

    await setUserStatus(db, superAdmin, student.id, "SUSPENDED");
    expect(await db.session.count({ where: { userId: student.id } })).toBe(0);
    const suspended = { ...student, status: "SUSPENDED" as const };
    await expect(getStudentLesson(db, suspended, lesson.id)).rejects.toBeInstanceOf(ForbiddenError);
    await setUserStatus(db, superAdmin, student.id, "ACTIVE");
    expect(await db.notification.count({ where: { userId: student.id } })).toBe(2);

    // A super admin can close another super admin while one active super admin remains.
    await setUserStatus(db, superAdmin, second.id, "DEACTIVATED");
    expect((await db.user.findUniqueOrThrow({ where: { id: second.id } })).status).toBe("DEACTIVATED");
  });

  it("refuses to remove or suspend the only active super admin", async () => {
    const only = await makeUser(db, ["SUPER_ADMIN", "TEACHER"]);
    const helper = { id: "00000000-0000-7000-8000-000000000001", status: "ACTIVE" as const, roles: ["SUPER_ADMIN" as const] };
    await expect(revokeRole(db, helper, only.id, "SUPER_ADMIN")).rejects.toThrow(/only active super administrator/);
    await expect(setUserStatus(db, helper, only.id, "SUSPENDED")).rejects.toThrow(/only active super administrator/);
  });

  it("searches by name, email or student code, with role and status filters", async () => {
    const admin = await makeUser(db, ["ACADEMY_ADMIN"]);
    const g = await grade(7);
    const s = await makeUser(db, ["STUDENT"], "PENDING");
    await db.studentProfile.create({ data: { userId: s.id, studentCode: "SMA-26-00777", gradeId: g.id } });
    await db.user.update({ where: { id: s.id }, data: { name: "Nimali Perera" } });
    await makeUser(db, ["TEACHER"]);
    expect((await listUsers(db, admin, { q: "nimali" })).users.map((u) => u.id)).toEqual([s.id]);
    expect((await listUsers(db, admin, { q: "00777" })).users.map((u) => u.id)).toEqual([s.id]);
    expect((await listUsers(db, admin, { role: "TEACHER" })).total).toBe(1);
    expect((await listUsers(db, admin, { status: "PENDING" })).total).toBe(1);
    const teacher = await makeUser(db, ["TEACHER"]);
    await expect(listUsers(db, teacher, {})).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("edits student details with validation", async () => {
    const admin = await makeUser(db, ["ACADEMY_ADMIN"]);
    const g = await grade(8);
    const s = await makeUser(db, ["STUDENT"]);
    await db.studentProfile.create({ data: { userId: s.id, studentCode: "SMA-26-00001" } });
    const input = { gradeId: g.id, medium: "ENGLISH", school: "Royal College", district: "Colombo", guardianName: "A Parent", guardianPhone: "077 123 4567", guardianEmail: "" };
    await expect(updateStudentProfile(db, admin, s.id, { ...input, guardianPhone: "call me" })).rejects.toThrow(/phone/);
    await updateStudentProfile(db, admin, s.id, input);
    expect(await db.studentProfile.findUniqueOrThrow({ where: { userId: s.id } })).toMatchObject({ gradeId: g.id, medium: "ENGLISH", guardianEmail: null, school: "Royal College" });
  });
});

describe("manual enrolments", () => {
  it("enrols, pauses, restores and cancels with notifications and audit", async () => {
    const admin = await makeUser(db, ["ACADEMY_ADMIN"]);
    const teacher = await makeUser(db, ["TEACHER"]);
    const { course, lesson } = await makeCourseWithLesson(db);
    const student = await makeUser(db, ["STUDENT"]);
    await expect(enrolStudent(db, admin, teacher.id, course.id, null)).rejects.toThrow(/student accounts/);
    await expect(enrolStudent(db, teacher, student.id, course.id, null)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(enrolStudent(db, admin, student.id, course.id, new Date(Date.now() - 1000))).rejects.toThrow(/future/);

    const e = await enrolStudent(db, admin, student.id, course.id, new Date(Date.now() + 86400000));
    expect((await getStudentLesson(db, student, lesson.id)).id).toBe(lesson.id);
    await expect(enrolStudent(db, admin, student.id, course.id, null)).rejects.toThrow(/already enrolled/);

    await setEnrolmentStatus(db, admin, e.id, "SUSPENDED");
    await expect(getStudentLesson(db, student, lesson.id)).rejects.toBeInstanceOf(ForbiddenError);
    await setEnrolmentStatus(db, admin, e.id, "ACTIVE");
    await setEnrolmentStatus(db, admin, e.id, "CANCELLED");
    await enrolStudent(db, admin, student.id, course.id, null); // re-enrolling reuses the row
    expect(await db.enrolment.count()).toBe(1);
    expect(await db.notification.count({ where: { userId: student.id } })).toBe(5);
    const log = await listAuditLog(db, admin, { action: "enrolment." });
    expect(log.rows.map((r) => r.action).sort()).toEqual(["enrolment.active", "enrolment.cancelled", "enrolment.manual", "enrolment.manual", "enrolment.suspended"]);
    await expect(listAuditLog(db, teacher)).rejects.toBeInstanceOf(ForbiddenError);
  });
});
