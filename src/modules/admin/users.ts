import { z } from "zod";
import type { RoleName } from "@/generated/prisma/enums";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { ADMIN_ROLES, ForbiddenError, hasPermission, requirePermission, type Permission, type Viewer } from "@/lib/auth/permissions";
import { AdminError, AdminNotFoundError } from "./errors";

/**
 * Account administration: search, account status, roles, staff accounts,
 * student details and manual enrolments.
 *
 * Guard rails, all on the server:
 * - nobody changes their own status or roles;
 * - accounts with an admin role can only be changed by a super admin
 *   (`roles.manage`), and the last active super admin can't be removed;
 * - each role needs its own permission to grant or revoke (below).
 */

type Db = PrismaClient;
type Tx = Prisma.TransactionClient;

/** The permission needed to grant or revoke each role from the admin portal. */
export const ROLE_GRANT_PERMISSION: Partial<Record<RoleName, Permission>> = {
  TEACHER: "teachers.manage",
  ACADEMY_ADMIN: "roles.manage",
  SUPER_ADMIN: "roles.manage",
};

export function grantableRoles(viewer: Viewer | null): RoleName[] {
  return (Object.keys(ROLE_GRANT_PERMISSION) as RoleName[]).filter((r) => hasPermission(viewer, ROLE_GRANT_PERMISSION[r]!));
}

const PAGE_SIZE = 50;

export async function listUsers(
  db: Db,
  viewer: Viewer | null,
  filter: { q?: string; role?: RoleName; status?: "PENDING" | "ACTIVE" | "SUSPENDED" | "DEACTIVATED"; page?: number },
) {
  requirePermission(viewer, "users.read");
  const q = filter.q?.trim().slice(0, 100);
  const where: Prisma.UserWhereInput = {
    ...(filter.role && { roles: { some: { role: filter.role } } }),
    ...(filter.status && { status: filter.status }),
    ...(q && {
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { email: { contains: q, mode: "insensitive" } },
        { studentProfile: { studentCode: { contains: q, mode: "insensitive" } } },
      ],
    }),
  };
  const page = Math.max(1, filter.page ?? 1);
  const [total, users] = await Promise.all([
    db.user.count({ where }),
    db.user.findMany({
      where,
      orderBy: [{ createdAt: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        name: true,
        email: true,
        status: true,
        createdAt: true,
        lastLoginAt: true,
        roles: { select: { role: true } },
        studentProfile: { select: { studentCode: true, grade: { select: { name: true } } } },
      },
    }),
  ]);
  return { total, page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)), users: users.map((u) => ({ ...u, roles: u.roles.map((r) => r.role) })) };
}

export async function getUserForAdmin(db: Db, viewer: Viewer | null, id: string) {
  requirePermission(viewer, "users.read");
  const u = await db.user.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      email: true,
      status: true,
      createdAt: true,
      lastLoginAt: true,
      roles: { orderBy: { grantedAt: "asc" }, select: { role: true, grantedAt: true } },
      accounts: { where: { providerId: "credential" }, select: { id: true } },
      studentProfile: {
        select: {
          studentCode: true,
          gradeId: true,
          medium: true,
          school: true,
          district: true,
          guardianName: true,
          guardianPhone: true,
          guardianEmail: true,
          grade: { select: { name: true } },
        },
      },
      enrolments: {
        orderBy: { createdAt: "desc" },
        select: { id: true, status: true, source: true, startsAt: true, endsAt: true, createdAt: true, course: { select: { id: true, title: true, slug: true } } },
      },
      courseAssignments: { select: { role: true, course: { select: { id: true, title: true, status: true } } } },
      _count: { select: { sessions: true } },
    },
  });
  if (!u) throw new AdminNotFoundError("Account not found.");
  const history = await db.auditLog.findMany({
    where: { OR: [{ entityType: "user", entityId: id }, { entityType: "enrolment", entityId: { in: u.enrolments.map((e) => e.id) } }] },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: { id: true, action: true, createdAt: true, before: true, after: true, actor: { select: { name: true } } },
  });
  const { accounts, ...rest } = u;
  return { ...rest, roles: u.roles, hasPassword: accounts.length > 0, history };
}

async function loadTarget(tx: Tx, viewer: Viewer, id: string) {
  if (viewer.id === id) throw new ForbiddenError("You can't change your own account here.");
  const t = await tx.user.findUnique({ where: { id }, select: { status: true, roles: { select: { role: true } } } });
  if (!t) throw new AdminNotFoundError("Account not found.");
  const roles = t.roles.map((r) => r.role);
  if (roles.some((r) => ADMIN_ROLES.has(r))) requirePermission(viewer, "roles.manage");
  return { status: t.status, roles };
}

async function assertNotLastSuperAdmin(tx: Tx, userId: string) {
  const others = await tx.user.count({ where: { id: { not: userId }, status: "ACTIVE", roles: { some: { role: "SUPER_ADMIN" } } } });
  if (others === 0) throw new AdminError("This is the only active super administrator. Make someone else a super administrator first.");
}

// ---------------------------------------------------------------------------
// Status
// ---------------------------------------------------------------------------

export async function setUserStatus(db: Db, viewer: Viewer | null, id: string, status: "ACTIVE" | "SUSPENDED" | "DEACTIVATED") {
  requirePermission(viewer, "users.manage");
  return db.$transaction(async (tx) => {
    const t = await loadTarget(tx, viewer, id);
    if (t.status === status) return { changed: false };
    if (t.status === "PENDING") throw new AdminError("Approve or reject this registration from the Registrations page.");
    if (status !== "ACTIVE" && t.roles.includes("SUPER_ADMIN")) await assertNotLastSuperAdmin(tx, id);
    await tx.user.update({ where: { id }, data: { status } });
    // A suspended or closed account is signed out everywhere at once.
    if (status !== "ACTIVE") await tx.session.deleteMany({ where: { userId: id } });
    await tx.notification.create({
      data: {
        userId: id,
        type: "ACCOUNT",
        title: status === "ACTIVE" ? "Your account is active again" : status === "SUSPENDED" ? "Your account is suspended" : "Your account is closed",
        body: status === "ACTIVE" ? "You can use the academy portal again." : "Please contact the academy if you have questions.",
      },
    });
    await tx.auditLog.create({
      data: { actorId: viewer.id, action: `user.status.${status.toLowerCase()}`, entityType: "user", entityId: id, before: { status: t.status }, after: { status } },
    });
    return { changed: true };
  });
}

/** Signs the account out on every device. */
export async function revokeSessions(db: Db, viewer: Viewer | null, id: string) {
  requirePermission(viewer, "users.manage");
  return db.$transaction(async (tx) => {
    await loadTarget(tx, viewer, id);
    const r = await tx.session.deleteMany({ where: { userId: id } });
    await tx.auditLog.create({ data: { actorId: viewer.id, action: "user.sessions.revoke", entityType: "user", entityId: id, after: { count: r.count } } });
    return r.count;
  });
}

// ---------------------------------------------------------------------------
// Roles
// ---------------------------------------------------------------------------

function requireRolePermission(viewer: Viewer, role: RoleName) {
  const p = ROLE_GRANT_PERMISSION[role];
  if (!p) throw new AdminError("That role can't be changed here.");
  requirePermission(viewer, p);
}

export async function grantRole(db: Db, viewer: Viewer | null, id: string, role: RoleName) {
  requirePermission(viewer, "users.manage");
  requireRolePermission(viewer, role);
  await db.$transaction(async (tx) => {
    const t = await loadTarget(tx, viewer, id);
    if (t.roles.includes(role)) return;
    if (t.status !== "ACTIVE") throw new AdminError("Activate the account before giving it a staff role.");
    await tx.userRole.create({ data: { userId: id, role, grantedBy: viewer.id } });
    if (role === "TEACHER") {
      const u = await tx.user.findUniqueOrThrow({ where: { id }, select: { name: true } });
      await tx.teacherProfile.upsert({ where: { userId: id }, update: {}, create: { userId: id, displayName: u.name } });
    }
    await tx.auditLog.create({ data: { actorId: viewer.id, action: "role.grant", entityType: "user", entityId: id, after: { role } } });
  });
}

export async function revokeRole(db: Db, viewer: Viewer | null, id: string, role: RoleName) {
  requirePermission(viewer, "users.manage");
  requireRolePermission(viewer, role);
  await db.$transaction(async (tx) => {
    const t = await loadTarget(tx, viewer, id);
    if (!t.roles.includes(role)) return;
    if (t.roles.length === 1) throw new AdminError("An account needs at least one role. Close the account instead.");
    if (role === "SUPER_ADMIN") await assertNotLastSuperAdmin(tx, id);
    await tx.userRole.delete({ where: { userId_role: { userId: id, role } } });
    // A former teacher keeps no access to course content.
    if (role === "TEACHER") await tx.courseTeacher.deleteMany({ where: { teacherId: id } });
    await tx.auditLog.create({ data: { actorId: viewer.id, action: "role.revoke", entityType: "user", entityId: id, before: { role } } });
  });
}

// ---------------------------------------------------------------------------
// Staff accounts
// ---------------------------------------------------------------------------

export const staffSchema = z.object({
  name: z.string().trim().min(2, "Enter the person's full name.").max(120),
  email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(200),
  role: z.enum(["TEACHER", "ACADEMY_ADMIN"]),
});

/**
 * Creates an active staff account with no password. The caller then sends
 * the person a link to choose their own password; the admin never sees it.
 */
export async function createStaffAccount(db: Db, viewer: Viewer | null, input: z.input<typeof staffSchema>) {
  requirePermission(viewer, "users.manage");
  const d = staffSchema.parse(input);
  requireRolePermission(viewer, d.role);
  if (await db.user.findUnique({ where: { email: d.email }, select: { id: true } })) {
    throw new AdminError("An account with this email already exists. Open it from the user list and give it the role there.");
  }
  return db.$transaction(async (tx) => {
    const u = await tx.user.create({
      data: { name: d.name, email: d.email, status: "ACTIVE", roles: { create: { role: d.role, grantedBy: viewer.id } } },
      select: { id: true, email: true },
    });
    if (d.role === "TEACHER") await tx.teacherProfile.create({ data: { userId: u.id, displayName: d.name } });
    await tx.auditLog.create({ data: { actorId: viewer.id, action: "user.create.staff", entityType: "user", entityId: u.id, after: { role: d.role } } });
    return u;
  });
}

// ---------------------------------------------------------------------------
// Student details
// ---------------------------------------------------------------------------

const blankToNull = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((s) => (s === "" ? null : s));

export const studentProfileSchema = z.object({
  gradeId: z
    .string()
    .transform((s) => (s === "" ? null : s))
    .pipe(z.string().uuid().nullable()),
  medium: z
    .string()
    .transform((s) => (s === "" ? null : s))
    .pipe(z.enum(["SINHALA", "ENGLISH"]).nullable()),
  school: blankToNull(160),
  district: blankToNull(80),
  guardianName: blankToNull(120),
  guardianPhone: blankToNull(40).refine((s) => s === null || /^[+\d][\d\s-]{6,}$/.test(s), "Enter a valid phone number."),
  guardianEmail: blankToNull(200).refine((s) => s === null || z.string().email().safeParse(s).success, "Enter a valid email address."),
});

export async function updateStudentProfile(db: Db, viewer: Viewer | null, id: string, input: z.input<typeof studentProfileSchema>) {
  requirePermission(viewer, "users.manage");
  const d = studentProfileSchema.parse(input);
  await db.$transaction(async (tx) => {
    await loadTarget(tx, viewer, id);
    const before = await tx.studentProfile.findUnique({ where: { userId: id }, select: { gradeId: true, medium: true } });
    if (!before) throw new AdminError("This account has no student profile.");
    await tx.studentProfile.update({ where: { userId: id }, data: d });
    await tx.auditLog.create({
      data: { actorId: viewer.id, action: "student.profile.update", entityType: "user", entityId: id, before, after: { gradeId: d.gradeId, medium: d.medium } },
    });
  });
}

// ---------------------------------------------------------------------------
// Enrolments (manual, for fees paid outside the site until Stage 11)
// ---------------------------------------------------------------------------

export async function enrolStudent(db: Db, viewer: Viewer | null, studentId: string, courseId: string, endsAt: Date | null) {
  requirePermission(viewer, "enrolments.manage");
  if (viewer.id === studentId) throw new ForbiddenError("You can't enrol your own account.");
  if (endsAt && endsAt.getTime() <= Date.now()) throw new AdminError("The end date must be in the future.");
  return db.$transaction(async (tx) => {
    const s = await tx.user.findUnique({ where: { id: studentId }, select: { status: true, roles: { select: { role: true } } } });
    if (!s || !s.roles.some((r) => r.role === "STUDENT")) throw new AdminError("Only student accounts can be enrolled.");
    const c = await tx.course.findUnique({ where: { id: courseId }, select: { title: true, slug: true, status: true } });
    if (!c) throw new AdminError("Choose a course.");
    if (c.status === "ARCHIVED") throw new AdminError("That course is archived.");
    const existing = await tx.enrolment.findUnique({ where: { studentId_courseId: { studentId, courseId } }, select: { id: true, status: true } });
    if (existing?.status === "ACTIVE") throw new AdminError("The student is already enrolled in this course.");
    const data = { status: "ACTIVE" as const, source: "MANUAL" as const, approvedById: viewer.id, startsAt: new Date(), endsAt };
    const e = existing
      ? await tx.enrolment.update({ where: { id: existing.id }, data, select: { id: true } })
      : await tx.enrolment.create({ data: { studentId, courseId, ...data }, select: { id: true } });
    await tx.notification.create({
      data: { userId: studentId, type: "ACCOUNT", title: `You can now start ${c.title}`, body: "Open the course to see your lessons.", link: `/student/courses/${c.slug}` },
    });
    await tx.auditLog.create({
      data: { actorId: viewer.id, action: "enrolment.manual", entityType: "enrolment", entityId: e.id, before: existing ? { status: existing.status } : undefined, after: { status: "ACTIVE", courseId, endsAt } },
    });
    return e;
  });
}

export async function setEnrolmentStatus(db: Db, viewer: Viewer | null, enrolmentId: string, status: "ACTIVE" | "SUSPENDED" | "CANCELLED") {
  requirePermission(viewer, "enrolments.manage");
  await db.$transaction(async (tx) => {
    const e = await tx.enrolment.findUnique({ where: { id: enrolmentId }, select: { status: true, studentId: true, endsAt: true, course: { select: { title: true, slug: true } } } });
    if (!e) throw new AdminNotFoundError("Enrolment not found.");
    if (e.studentId === viewer.id) throw new ForbiddenError("You can't change your own enrolment.");
    if (e.status === status) return;
    if (e.status === "PENDING") throw new AdminError("Decide pending requests from the Course requests page.");
    if (status === "ACTIVE" && e.endsAt && e.endsAt <= new Date()) throw new AdminError("This enrolment has ended. Enrol the student again with a new end date.");
    await tx.enrolment.update({ where: { id: enrolmentId }, data: { status, ...(status === "ACTIVE" && { approvedById: viewer.id }) } });
    await tx.notification.create({
      data: {
        userId: e.studentId,
        type: "ACCOUNT",
        title: status === "ACTIVE" ? `Your access to ${e.course.title} is back` : `Your access to ${e.course.title} is paused`,
        body: status === "ACTIVE" ? "Open the course to continue." : "Please contact the academy if you have questions.",
        link: status === "ACTIVE" ? `/student/courses/${e.course.slug}` : "/contact",
      },
    });
    await tx.auditLog.create({ data: { actorId: viewer.id, action: `enrolment.${status.toLowerCase()}`, entityType: "enrolment", entityId: enrolmentId, before: { status: e.status }, after: { status } } });
  });
}

// ---------------------------------------------------------------------------
// Audit log
// ---------------------------------------------------------------------------

export async function listAuditLog(db: Db, viewer: Viewer | null, opts: { page?: number; action?: string } = {}) {
  requirePermission(viewer, "audit.read");
  const page = Math.max(1, opts.page ?? 1);
  const where: Prisma.AuditLogWhereInput = opts.action ? { action: { startsWith: opts.action.slice(0, 60) } } : {};
  const [total, rows] = await Promise.all([
    db.auditLog.count({ where }),
    db.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: { id: true, action: true, entityType: true, entityId: true, before: true, after: true, createdAt: true, actor: { select: { id: true, name: true } } },
    }),
  ]);
  return { total, page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)), rows };
}
