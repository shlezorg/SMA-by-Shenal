import { describe, expect, it } from "vitest";
import { slugify } from "@/modules/admin/academics";
import { parseRupees } from "@/modules/admin/plans";
import { grantableRoles, ROLE_GRANT_PERMISSION } from "@/modules/admin/users";

const v = (roles: ("SUPER_ADMIN" | "ACADEMY_ADMIN" | "TEACHER")[]) => ({ id: "x", status: "ACTIVE" as const, roles });

describe("admin helpers", () => {
  it("parses rupee amounts into cents without floating point", () => {
    expect(parseRupees("1500")).toBe(150000);
    expect(parseRupees("1,500.5")).toBe(150050);
    expect(parseRupees("Rs. 2,000.05")).toBe(200005);
    expect(parseRupees("0.1")).toBe(10);
    for (const bad of ["", "abc", "1.234", "-5", "1e3", "12345678"]) expect(parseRupees(bad)).toBeNull();
  });

  it("makes course web addresses from titles", () => {
    expect(slugify("Grade 9 Mathematics (Sinhala medium)")).toBe("grade-9-mathematics-sinhala-medium");
    expect(slugify("  O/L  Revision -- 2027 ")).toBe("ol-revision-2027");
    expect(slugify("ගණිතය")).toBe("");
  });

  it("only super admins can hand out admin roles", () => {
    expect(grantableRoles(v(["SUPER_ADMIN"])).sort()).toEqual(["ACADEMY_ADMIN", "SUPER_ADMIN", "TEACHER"]);
    expect(grantableRoles(v(["ACADEMY_ADMIN"]))).toEqual(["TEACHER"]);
    expect(grantableRoles(v(["TEACHER"]))).toEqual([]);
    expect(grantableRoles(null)).toEqual([]);
    expect(ROLE_GRANT_PERMISSION.STUDENT).toBeUndefined();
  });
});

describe("email outcome capture", () => {
  it("reports a failure that would otherwise be swallowed", async () => {
    const { captureEmailOutcome, recordEmailError } = await import("@/lib/auth/email-outcome");
    const swallow = async (fn: () => Promise<void>) => fn().catch(() => undefined);
    const failed = await captureEmailOutcome(() => swallow(async () => {
      recordEmailError(new Error("no key"));
      throw new Error("no key");
    }));
    expect(failed.sent).toBe(false);
    expect(await captureEmailOutcome(() => swallow(async () => undefined))).toMatchObject({ sent: true });
    recordEmailError(new Error("outside")); // no capture running: ignored
  });
});
