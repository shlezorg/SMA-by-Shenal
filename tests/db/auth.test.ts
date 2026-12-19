import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getAuth } from "@/lib/auth/server";
import { db } from "@/lib/db";
import { clearDevOutbox, devOutbox } from "@/lib/email";
import { registerStudent } from "@/modules/accounts/registration";
import { resetDb } from "./helpers";

const signUp = async (b: { name: string; email: string; password: string }) => {
  const res = await getAuth().api.signUpEmail({ body: b });
  return { userId: res.user.id };
};

const valid = {
  name: "Nimali Perera",
  email: "nimali@example.test",
  password: "correct horse 42",
  confirmPassword: "correct horse 42",
  gradeLevel: "8",
  medium: "SINHALA",
  dateOfBirth: "2013-04-02",
  school: "Example Vidyalaya",
  guardianName: "Sunil Perera",
  guardianPhone: "077 123 4567",
  guardianEmail: "",
  acceptTerms: true,
  guardianConsent: true,
};

beforeEach(async () => {
  await resetDb(db);
  clearDevOutbox();
  await db.grade.createMany({
    data: [
      { level: 8, name: "Grade 8" },
      { level: 12, name: "Grade 12", isActive: false },
    ],
  });
});
afterAll(() => db.$disconnect());

describe("student registration", () => {
  it("creates a PENDING student with guardian details, consent records and an audit entry", async () => {
    const res = await registerStudent(db, signUp, valid, { ipAddress: "203.0.113.5" });
    expect(res.ok).toBe(true);
    const userId = (res as { userId: string }).userId;

    const user = await db.user.findUniqueOrThrow({
      where: { id: userId },
      include: { roles: true, studentProfile: { include: { grade: true } }, consentsAsSubject: true, accounts: true },
    });
    expect(user.status).toBe("PENDING");
    expect(user.roles.map((r) => r.role)).toEqual(["STUDENT"]);
    expect(user.studentProfile?.grade?.level).toBe(8);
    expect(user.studentProfile?.guardianName).toBe("Sunil Perera");
    expect(user.studentProfile?.studentCode).toMatch(/^SMA-\d{2}-[A-Z2-9]{5}$/);
    expect(user.consentsAsSubject.map((c) => c.type).sort()).toEqual(["GUARDIAN_CONSENT", "PRIVACY", "TERMS"]);
    expect(await db.auditLog.count({ where: { action: "user.register", entityId: userId } })).toBe(1);

    // The password is stored only as a hash.
    const credential = user.accounts.find((a) => a.providerId === "credential");
    expect(credential?.password).toBeTruthy();
    expect(credential?.password).not.toContain("correct horse");
  });

  it("rejects missing guardian consent, mismatched passwords and a bad phone number", async () => {
    const res = await registerStudent(db, signUp, {
      ...valid,
      guardianConsent: undefined,
      confirmPassword: "different",
      guardianPhone: "12",
    });
    expect(res.ok).toBe(false);
    const errors = (res as { errors: Record<string, string> }).errors;
    expect(Object.keys(errors).sort()).toEqual(["confirmPassword", "guardianConsent", "guardianPhone"]);
    expect(await db.user.count()).toBe(0);
  });

  it("refuses grades that are not open", async () => {
    const res = await registerStudent(db, signUp, { ...valid, gradeLevel: "12" });
    expect(res).toEqual({ ok: false, errors: { gradeLevel: "Choose a grade from the list." } });
    expect(await db.user.count()).toBe(0);
  });

  it("gives the same answer for an email that is already registered, without a second account", async () => {
    await registerStudent(db, signUp, valid);
    const again = await registerStudent(db, signUp, { ...valid, name: "Someone Else" });
    expect(again.ok).toBe(false);
    expect((again as { errors: { email?: string } }).errors.email).toMatch(/can't be used/);
    expect(await db.user.count()).toBe(1);
  });

  it("removes the credential again if saving the profile fails", async () => {
    const failing = new Proxy(db, {
      get(target, prop, receiver) {
        if (prop === "$transaction") return async () => { throw new Error("simulated failure"); };
        return Reflect.get(target, prop, receiver);
      },
    });
    await expect(registerStudent(failing, signUp, valid)).rejects.toThrow("simulated failure");
    expect(await db.user.count()).toBe(0);
    expect(await db.account.count()).toBe(0);
  });

  it("ignores attempts to set status or roles through the public sign-up API", async () => {
    const res = await getAuth().api.signUpEmail({
      body: { name: "Mallory", email: "mallory@example.test", password: "password123", status: "ACTIVE" } as never,
    }).catch((e: unknown) => e);
    if (res instanceof Error) {
      // Rejected outright: also acceptable.
      expect(await db.user.count({ where: { email: "mallory@example.test" } })).toBe(0);
      return;
    }
    const user = await db.user.findUniqueOrThrow({ where: { email: "mallory@example.test" }, include: { roles: true } });
    expect(user.status).toBe("PENDING");
    expect(user.roles).toEqual([]);
  });
});

describe("sign-in and sessions", () => {
  it("signs in with the right password only, and stores the session in the database", async () => {
    await registerStudent(db, signUp, valid);
    await expect(
      getAuth().api.signInEmail({ body: { email: valid.email, password: "wrong password" } }),
    ).rejects.toThrow();
    const ok = await getAuth().api.signInEmail({ body: { email: valid.email, password: valid.password } });
    expect(ok.user.email).toBe(valid.email);
    expect(await db.session.count({ where: { userId: ok.user.id } })).toBeGreaterThan(0);
  });
});

describe("password reset", () => {
  it("emails a one-time link; the new password works and old sessions are revoked", async () => {
    const reg = await registerStudent(db, signUp, valid);
    const userId = (reg as { userId: string }).userId;
    await getAuth().api.signInEmail({ body: { email: valid.email, password: valid.password } });
    expect(await db.session.count({ where: { userId } })).toBeGreaterThan(0);

    await getAuth().api.requestPasswordReset({ body: { email: valid.email, redirectTo: "/reset-password" } });
    const mail = devOutbox().at(-1);
    expect(mail?.to).toBe(valid.email);
    const token = mail!.text.match(/reset-password\/([^?\s]+)/)?.[1];
    expect(token).toBeTruthy();

    await getAuth().api.resetPassword({ body: { token: token!, newPassword: "a brand new pass" } });
    expect(await db.session.count({ where: { userId } })).toBe(0);
    await expect(getAuth().api.signInEmail({ body: { email: valid.email, password: valid.password } })).rejects.toThrow();
    await expect(
      getAuth().api.signInEmail({ body: { email: valid.email, password: "a brand new pass" } }),
    ).resolves.toBeTruthy();

    // The token cannot be used twice.
    await expect(getAuth().api.resetPassword({ body: { token: token!, newPassword: "yet another one" } })).rejects.toThrow();
  });

  it("does not reveal whether an email is registered", async () => {
    await expect(
      getAuth().api.requestPasswordReset({ body: { email: "nobody@example.test", redirectTo: "/reset-password" } }),
    ).resolves.toBeTruthy();
    expect(devOutbox()).toHaveLength(0);
  });
});
