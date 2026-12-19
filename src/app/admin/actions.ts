"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z, ZodError } from "zod";
import type { RoleName } from "@/generated/prisma/enums";
import { captureEmailOutcome } from "@/lib/auth/email-outcome";
import { getAuth } from "@/lib/auth/server";
import { getCurrentUser } from "@/lib/auth/viewer";
import { db } from "@/lib/db";
import * as parents from "@/modules/accounts/parents";
import * as academics from "@/modules/admin/academics";
import { AdminError } from "@/modules/admin/errors";
import * as plans from "@/modules/admin/plans";
import * as users from "@/modules/admin/users";

// Form values are only IDs and text. Every module function checks the
// signed-in user's permissions again; hiding a button is never the check.

const uuid = z.string().uuid();

function str(form: FormData, key: string) {
  const v = form.get(key);
  return typeof v === "string" ? v : "";
}
function id(form: FormData, key = "id") {
  return uuid.parse(form.get(key));
}
function backTo(form: FormData) {
  const b = str(form, "back");
  return /^\/admin\/[\w/-]*$/.test(b) ? b : "/admin";
}
function messageOf(e: unknown): string | null {
  if (e instanceof AdminError) return e.message;
  if (e instanceof ZodError) return e.issues[0]?.message ?? "Please check the form.";
  return null;
}

type Viewer = Awaited<ReturnType<typeof getCurrentUser>>;

/** Runs a change, then returns to the page with ?ok= or ?error=. */
async function run<T>(form: FormData, fn: (viewer: Viewer) => Promise<T>, done: string | ((r: T) => string) = "saved") {
  const back = backTo(form);
  let to: string;
  try {
    const r = await fn(await getCurrentUser());
    to = typeof done === "function" ? done(r) : `${back}?ok=${encodeURIComponent(done)}`;
  } catch (e) {
    const error = messageOf(e);
    if (!error) throw e;
    to = `${back}?error=${encodeURIComponent(error.slice(0, 200))}`;
  }
  revalidatePath("/", "layout");
  redirect(to);
}

// ---------------------------------------------------------------------------
// Grades
// ---------------------------------------------------------------------------

export async function createGradeAction(form: FormData) {
  await run(form, (v) => academics.createGrade(db, v, { level: str(form, "level"), name: str(form, "name") }), "grade-added");
}
export async function updateGradeAction(form: FormData) {
  await run(form, (v) => academics.updateGrade(db, v, id(form), { name: str(form, "name"), isActive: form.get("isActive") === "on" }));
}

// ---------------------------------------------------------------------------
// Courses
// ---------------------------------------------------------------------------

function courseInput(form: FormData): academics.CourseInput {
  return {
    title: str(form, "title"),
    slug: str(form, "slug"),
    gradeId: str(form, "gradeId"),
    medium: str(form, "medium") as "SINHALA",
    summary: str(form, "summary"),
    description: str(form, "description"),
    isFree: form.get("isFree") === "on",
  };
}

export async function createCourseAction(form: FormData) {
  await run(form, (v) => academics.createCourse(db, v, courseInput(form)), (c) => `/admin/courses/${c.id}?ok=created`);
}
export async function updateCourseAction(form: FormData) {
  await run(form, (v) => academics.updateCourse(db, v, id(form), courseInput(form)));
}
export async function setCourseStatusAction(form: FormData) {
  const status = z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).parse(form.get("status"));
  await run(form, (v) => academics.setCourseStatus(db, v, id(form), status), status.toLowerCase());
}
export async function deleteCourseAction(form: FormData) {
  await run(form, (v) => academics.deleteCourse(db, v, id(form)), () => "/admin/courses?ok=deleted");
}
export async function assignTeacherAction(form: FormData) {
  const role = z.enum(["LEAD", "ASSISTANT"]).parse(form.get("role"));
  await run(form, (v) => academics.assignTeacher(db, v, id(form), id(form, "teacherId"), role), "teacher-assigned");
}
export async function removeTeacherAction(form: FormData) {
  await run(form, (v) => academics.removeTeacher(db, v, id(form), id(form, "teacherId")), "teacher-removed");
}

// ---------------------------------------------------------------------------
// Fee plans
// ---------------------------------------------------------------------------

function planInput(form: FormData): plans.PlanInput {
  return {
    name: str(form, "name"),
    description: str(form, "description"),
    amount: str(form, "amount"),
    interval: str(form, "interval") as "MONTH",
    intervalCount: str(form, "intervalCount") || "1",
    trialDays: str(form, "trialDays") || "0",
    courseId: str(form, "courseId"),
    gradeId: str(form, "gradeId"),
    medium: str(form, "medium"),
  };
}

export async function createPlanAction(form: FormData) {
  await run(form, (v) => plans.createPlan(db, v, planInput(form)), "plan-added");
}
export async function updatePlanAction(form: FormData) {
  await run(form, (v) => plans.updatePlan(db, v, id(form), planInput(form)), () => "/admin/fees?ok=saved");
}
export async function setPlanActiveAction(form: FormData) {
  await run(form, (v) => plans.setPlanActive(db, v, id(form), form.get("active") === "true"));
}

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------

/** Sends the one-hour "choose your password" link through Better Auth. */
async function sendPasswordLink(email: string) {
  const h = await headers();
  try {
    const { sent, error } = await captureEmailOutcome(() => getAuth().api.requestPasswordReset({ body: { email, redirectTo: "/login" }, headers: h }));
    if (!sent) console.error("Could not send the password link", error);
    return sent;
  } catch (e) {
    console.error("Could not send the password link", e);
    return false;
  }
}

export async function createStaffAction(form: FormData) {
  await run(
    form,
    async (v) => {
      const u = await users.createStaffAccount(db, v, { name: str(form, "name"), email: str(form, "email"), role: str(form, "role") as "TEACHER" });
      return { id: u.id, sent: await sendPasswordLink(u.email) };
    },
    (r) => `/admin/users/${r.id}?ok=${r.sent ? "invited" : "invite-failed"}`,
  );
}

export async function resendPasswordLinkAction(form: FormData) {
  await run(form, async (v) => {
    const u = await users.getUserForAdmin(db, v, id(form));
    if (u.status !== "ACTIVE") throw new AdminError("Activate the account first.");
    if (!(await sendPasswordLink(u.email))) throw new AdminError("The email could not be sent. Check that email (Resend) is set up.");
  }, "link-sent");
}

export async function setUserStatusAction(form: FormData) {
  const status = z.enum(["ACTIVE", "SUSPENDED", "DEACTIVATED"]).parse(form.get("status"));
  await run(form, (v) => users.setUserStatus(db, v, id(form), status), status.toLowerCase());
}
export async function revokeSessionsAction(form: FormData) {
  await run(form, (v) => users.revokeSessions(db, v, id(form)), "signed-out");
}

const role = z.enum(["TEACHER", "ACADEMY_ADMIN", "SUPER_ADMIN"]);
export async function grantRoleAction(form: FormData) {
  const r = role.parse(form.get("role")) as RoleName;
  await run(form, (v) => users.grantRole(db, v, id(form), r), "role-granted");
}
export async function revokeRoleAction(form: FormData) {
  const r = role.parse(form.get("role")) as RoleName;
  await run(form, (v) => users.revokeRole(db, v, id(form), r), "role-removed");
}

export async function updateStudentProfileAction(form: FormData) {
  await run(form, (v) =>
    users.updateStudentProfile(db, v, id(form), {
      gradeId: str(form, "gradeId"),
      medium: str(form, "medium"),
      school: str(form, "school"),
      district: str(form, "district"),
      guardianName: str(form, "guardianName"),
      guardianPhone: str(form, "guardianPhone"),
      guardianEmail: str(form, "guardianEmail"),
    }),
  );
}

export async function enrolStudentAction(form: FormData) {
  const endsRaw = str(form, "endsAt");
  if (endsRaw && !/^\d{4}-\d{2}-\d{2}$/.test(endsRaw)) throw new Error("Bad date");
  // The end date is inclusive: access lasts until the end of that day in Sri Lanka.
  const endsAt = endsRaw ? new Date(`${endsRaw}T23:59:59+05:30`) : null;
  await run(form, (v) => users.enrolStudent(db, v, id(form), id(form, "courseId"), endsAt), "enrolled");
}
export async function setEnrolmentStatusAction(form: FormData) {
  const status = z.enum(["ACTIVE", "SUSPENDED", "CANCELLED"]).parse(form.get("status"));
  await run(form, (v) => users.setEnrolmentStatus(db, v, id(form, "enrolmentId"), status), `enrolment-${status.toLowerCase()}`);
}

// ---------------------------------------------------------------------------
// Parent links
// ---------------------------------------------------------------------------

export async function decideParentLinkAction(form: FormData) {
  const decision = z.enum(["approve", "reject"]).parse(form.get("decision"));
  await run(form, (v) => parents.decideParentLink(db, v, id(form), decision), decision === "approve" ? "link-approved" : "link-rejected");
}
export async function revokeParentLinkAction(form: FormData) {
  await run(form, (v) => parents.revokeParentLink(db, v, id(form)), "link-revoked");
}
