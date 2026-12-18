import type { RoleName, UserStatus } from "@/generated/prisma/enums";

/**
 * Role-based permissions.
 *
 * Two layers, both enforced on the server:
 * 1. Capabilities: what a role may do at all (this file, static and reviewed
 *    in code, so a permission change is visible in a pull request).
 * 2. Scope: which records the capability applies to (a teacher's own
 *    courses, a parent's linked children). See ./scope.ts.
 *
 * Hiding a button in the UI is never the check; every server action and
 * route handler calls `requirePermission` and, where a record is involved,
 * a scope check.
 */

export const PERMISSIONS = [
  // System
  "system.settings.manage",
  "roles.manage",
  "audit.read",
  // People
  "users.read",
  "users.manage", // register, approve, suspend students and parents
  "teachers.manage",
  "parentLinks.manage",
  // Academic structure and pricing
  "academics.manage", // grades, courses, subjects, topics
  "pricing.manage",
  "enrolments.manage",
  // Teaching content (scoped to assigned courses for teachers)
  "content.manage",
  "questionBank.manage",
  "assessments.manage",
  "assignments.mark",
  "liveClasses.manage",
  "announcements.publish",
  // Public website
  "enquiries.manage", // read and close contact-form messages
  // Money
  "payments.read",
  "payments.verify",
  "refunds.decide",
  // Learning (as a student)
  "learn.access",
  // Student records (scoped)
  "studentRecords.read",
  // Analytics
  "analytics.academy",
  "analytics.course",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const ALL = new Set<Permission>(PERMISSIONS);

export const ROLE_PERMISSIONS: Record<RoleName, ReadonlySet<Permission>> = {
  SUPER_ADMIN: ALL,
  ACADEMY_ADMIN: new Set<Permission>([
    "audit.read",
    "users.read",
    "users.manage",
    "teachers.manage",
    "parentLinks.manage",
    "academics.manage",
    "pricing.manage",
    "enrolments.manage",
    "content.manage",
    "questionBank.manage",
    "assessments.manage",
    "assignments.mark",
    "liveClasses.manage",
    "announcements.publish",
    "enquiries.manage",
    "payments.read",
    "payments.verify",
    "refunds.decide",
    "studentRecords.read",
    "analytics.academy",
    "analytics.course",
  ]),
  TEACHER: new Set<Permission>([
    "content.manage",
    "questionBank.manage",
    "assessments.manage",
    "assignments.mark",
    "liveClasses.manage",
    "announcements.publish",
    "studentRecords.read",
    "analytics.course",
  ]),
  STUDENT: new Set<Permission>(["learn.access", "studentRecords.read"]),
  PARENT: new Set<Permission>(["studentRecords.read", "payments.read"]),
};

/** Roles whose capabilities are not limited to assigned or linked records. */
export const ADMIN_ROLES: ReadonlySet<RoleName> = new Set<RoleName>(["SUPER_ADMIN", "ACADEMY_ADMIN"]);

export interface Viewer {
  id: string;
  status: UserStatus;
  roles: readonly RoleName[];
}

export class ForbiddenError extends Error {
  readonly status = 403;
  constructor(message = "You do not have permission to do this.") {
    super(message);
    this.name = "ForbiddenError";
  }
}

export function isActive(viewer: Viewer | null | undefined): viewer is Viewer {
  return !!viewer && viewer.status === "ACTIVE";
}

export function isAdmin(viewer: Viewer | null | undefined): boolean {
  return isActive(viewer) && viewer.roles.some((r) => ADMIN_ROLES.has(r));
}

/** True when any of the viewer's roles grants the permission. Inactive users have none. */
export function hasPermission(viewer: Viewer | null | undefined, permission: Permission): boolean {
  if (!isActive(viewer)) return false;
  return viewer.roles.some((role) => ROLE_PERMISSIONS[role]?.has(permission));
}

export function requirePermission(viewer: Viewer | null | undefined, permission: Permission): asserts viewer is Viewer {
  if (!hasPermission(viewer, permission)) throw new ForbiddenError();
}
