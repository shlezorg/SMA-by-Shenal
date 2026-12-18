import { describe, expect, it } from "vitest";
import {
  ForbiddenError,
  hasPermission,
  isAdmin,
  PERMISSIONS,
  requirePermission,
  ROLE_PERMISSIONS,
  type Viewer,
} from "@/lib/auth/permissions";

const v = (roles: Viewer["roles"], status: Viewer["status"] = "ACTIVE"): Viewer => ({ id: "u1", status, roles });

describe("role capabilities", () => {
  it("gives the super admin every permission", () => {
    for (const p of PERMISSIONS) expect(hasPermission(v(["SUPER_ADMIN"]), p)).toBe(true);
  });

  it("keeps system administration away from academy admins", () => {
    const admin = v(["ACADEMY_ADMIN"]);
    expect(hasPermission(admin, "system.settings.manage")).toBe(false);
    expect(hasPermission(admin, "roles.manage")).toBe(false);
    expect(hasPermission(admin, "users.manage")).toBe(true);
    expect(hasPermission(admin, "payments.verify")).toBe(true);
  });

  it("keeps teachers out of admin, people and money functions", () => {
    const teacher = v(["TEACHER"]);
    for (const p of [
      "users.manage",
      "teachers.manage",
      "academics.manage",
      "pricing.manage",
      "enrolments.manage",
      "payments.read",
      "payments.verify",
      "refunds.decide",
      "audit.read",
      "analytics.academy",
      "system.settings.manage",
    ] as const) {
      expect(hasPermission(teacher, p), p).toBe(false);
    }
    expect(hasPermission(teacher, "questionBank.manage")).toBe(true);
    expect(hasPermission(teacher, "liveClasses.manage")).toBe(true);
  });

  it("limits students to learning and their own records", () => {
    expect([...ROLE_PERMISSIONS.STUDENT].sort()).toEqual(["learn.access", "studentRecords.read"]);
  });

  it("limits parents to linked records and payments", () => {
    expect([...ROLE_PERMISSIONS.PARENT].sort()).toEqual(["payments.read", "studentRecords.read"]);
    expect(hasPermission(v(["PARENT"]), "learn.access")).toBe(false);
  });

  it("combines permissions across multiple roles", () => {
    const both = v(["TEACHER", "PARENT"]);
    expect(hasPermission(both, "payments.read")).toBe(true);
    expect(hasPermission(both, "questionBank.manage")).toBe(true);
  });
});

describe("inactive accounts", () => {
  it.each(["PENDING", "SUSPENDED", "DEACTIVATED"] as const)("%s users have no permissions", (status) => {
    const viewer = v(["SUPER_ADMIN"], status);
    for (const p of PERMISSIONS) expect(hasPermission(viewer, p)).toBe(false);
    expect(isAdmin(viewer)).toBe(false);
  });

  it("anonymous visitors have no permissions", () => {
    expect(hasPermission(null, "learn.access")).toBe(false);
  });
});

describe("requirePermission", () => {
  it("throws a 403 ForbiddenError when denied", () => {
    expect(() => requirePermission(v(["STUDENT"]), "users.manage")).toThrow(ForbiddenError);
    try {
      requirePermission(v(["STUDENT"]), "users.manage");
    } catch (e) {
      expect((e as ForbiddenError).status).toBe(403);
    }
  });

  it("passes when allowed", () => {
    expect(() => requirePermission(v(["ACADEMY_ADMIN"]), "users.manage")).not.toThrow();
  });
});
