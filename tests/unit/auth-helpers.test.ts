import { describe, expect, it } from "vitest";
import { homeFor } from "@/lib/auth/home";
import { safeNext } from "@/lib/safe-redirect";
import { formToRegistration, makeStudentCode, registrationSchema } from "@/modules/accounts/registration";

describe("safeNext (no open redirects)", () => {
  it.each([
    ["/student", "/student"],
    ["/admin/registrations?x=1", "/admin/registrations?x=1"],
    ["https://evil.example", "/dashboard"],
    ["//evil.example", "/dashboard"],
    ["/\\evil.example", "/dashboard"],
    ["/api/auth/sign-out", "/dashboard"],
    [undefined, "/dashboard"],
  ])("%s → %s", (input, out) => {
    expect(safeNext(input)).toBe(out);
  });
});

describe("homeFor", () => {
  it("sends inactive accounts to their account page", () => {
    expect(homeFor({ status: "PENDING", roles: ["STUDENT"] })).toBe("/account");
    expect(homeFor({ status: "SUSPENDED", roles: ["SUPER_ADMIN"] })).toBe("/account");
  });
  it("prefers admin, then teacher, student, parent", () => {
    expect(homeFor({ status: "ACTIVE", roles: ["PARENT", "ACADEMY_ADMIN"] })).toBe("/admin");
    expect(homeFor({ status: "ACTIVE", roles: ["PARENT", "TEACHER"] })).toBe("/teacher");
    expect(homeFor({ status: "ACTIVE", roles: ["STUDENT"] })).toBe("/student");
    expect(homeFor({ status: "ACTIVE", roles: ["PARENT"] })).toBe("/parent");
    expect(homeFor({ status: "ACTIVE", roles: [] })).toBe("/account");
  });
});

describe("registration form parsing", () => {
  it("treats unchecked boxes as missing consent", () => {
    const f = new FormData();
    f.set("name", "A Student");
    const parsed = registrationSchema.safeParse(formToRegistration(f));
    expect(parsed.success).toBe(false);
    const paths = parsed.error!.issues.map((i) => i.path[0]);
    expect(paths).toContain("acceptTerms");
    expect(paths).toContain("guardianConsent");
  });

  it("normalises the email and rejects future birth dates", () => {
    const base = {
      name: "A Student",
      email: "  Mixed@Example.TEST ",
      password: "password1",
      confirmPassword: "password1",
      gradeLevel: "6",
      medium: "ENGLISH",
      guardianName: "A Parent",
      guardianPhone: "+94 77 123 4567",
      acceptTerms: true,
      guardianConsent: true,
    };
    const ok = registrationSchema.parse(base);
    expect(ok.email).toBe("mixed@example.test");
    expect(ok.gradeLevel).toBe(6);
    const future = registrationSchema.safeParse({ ...base, dateOfBirth: "2999-01-01" });
    expect(future.success).toBe(false);
  });
});

describe("makeStudentCode", () => {
  it("uses the year and an unambiguous alphabet", () => {
    const code = makeStudentCode(new Date("2027-03-01T00:00:00Z"));
    expect(code).toMatch(/^SMA-27-[A-HJKMNP-Z2-9]{5}$/);
  });
});
