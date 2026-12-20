import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getAuth } from "@/lib/auth/server";
import { clearDevOutbox, devOutbox } from "@/lib/email";
import { approveRegistration, rejectRegistration } from "@/modules/accounts/approval";
import { sendAccountEmail } from "@/modules/accounts/account-emails";
import { decideParentLink, listPendingParentLinks, registerParent } from "@/modules/accounts/parents";
import { registerStudent } from "@/modules/accounts/registration";
import { makeUser, resetDb, testDb } from "./helpers";

const db = testDb();
beforeEach(async () => {
  await resetDb(db);
  clearDevOutbox();
  await db.grade.create({ data: { level: 8, name: "Grade 8" } });
});
afterAll(() => db.$disconnect());

const signUp = async (b: { name: string; email: string; password: string }) => {
  const res = await getAuth().api.signUpEmail({ body: b });
  return { userId: res.user.id };
};

const student = {
  name: "Nimali Perera",
  email: "nimali@example.test",
  password: "correct horse 42",
  confirmPassword: "correct horse 42",
  gradeLevel: "8",
  medium: "SINHALA",
  guardianName: "Sunethra Perera",
  guardianPhone: "0771234567",
  guardianEmail: "Sunethra@example.test",
  guardianConsent: true,
  acceptTerms: true,
};

const sent = () => devOutbox().map((m) => `${m.to}: ${m.subject}`);

describe("registration and approval emails", () => {
  it("emails the student and guardian when a registration is received, approved or rejected", async () => {
    const res = await registerStudent(db, signUp, student);
    expect(res.ok).toBe(true);
    expect(sent()).toEqual([
      "nimali@example.test: We received your registration – SMA by Shenal",
      "sunethra@example.test: We received your registration – SMA by Shenal",
    ]);

    clearDevOutbox();
    const admin = await makeUser(db, ["ACADEMY_ADMIN"]);
    await approveRegistration(db, admin, res.ok ? res.userId : "");
    expect(sent()).toEqual([
      "nimali@example.test: Your account is approved – SMA by Shenal",
      "sunethra@example.test: Your account is approved – SMA by Shenal",
    ]);
    expect(devOutbox()[0]?.text).toMatch(/now active/);

    // Deciding again changes nothing and sends nothing.
    clearDevOutbox();
    await rejectRegistration(db, admin, res.ok ? res.userId : "");
    expect(sent()).toEqual([]);
  });

  it("emails a rejected student", async () => {
    const res = await registerStudent(db, signUp, { ...student, guardianEmail: "" });
    clearDevOutbox();
    await rejectRegistration(db, await makeUser(db, ["SUPER_ADMIN"]), res.ok ? res.userId : "");
    expect(sent()).toEqual(["nimali@example.test: About your registration – SMA by Shenal"]);
  });

  it("emails a parent when their request is received and decided", async () => {
    const s = await registerStudent(db, signUp, student);
    if (!s.ok) throw new Error("student registration failed");
    const code = (await db.studentProfile.findUniqueOrThrow({ where: { userId: s.userId } })).studentCode;
    clearDevOutbox();
    const p = await registerParent(db, signUp, {
      name: "Sunethra Perera",
      email: "mum@example.test",
      phone: "0771234567",
      password: "correct horse 42",
      confirmPassword: "correct horse 42",
      studentCode: code,
      studentName: "Nimali",
      relationship: "MOTHER",
      acceptTerms: true,
    });
    expect(p.ok).toBe(true);
    expect(sent()).toEqual(["mum@example.test: We received your parent account request – SMA by Shenal"]);

    clearDevOutbox();
    const admin = await makeUser(db, ["ACADEMY_ADMIN"]);
    const [link] = await listPendingParentLinks(db, admin);
    await decideParentLink(db, admin, link!.id, "approve");
    expect(sent()).toEqual(["mum@example.test: You're now linked to Nimali Perera – SMA by Shenal"]);
  });

  it("a failing email provider never blocks the account change", async () => {
    // Production without RESEND_API_KEY makes sendEmail throw; the helper logs it and carries on.
    const { env } = await import("@/lib/env");
    const cached = env();
    const before = { NODE_ENV: cached.NODE_ENV, RESEND_API_KEY: cached.RESEND_API_KEY };
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      Object.assign(cached, { NODE_ENV: "production", RESEND_API_KEY: undefined });
      expect(await sendAccountEmail(["someone@example.test"], "student-approved", { name: "X" })).toBe(0);
      expect(spy).toHaveBeenCalledOnce();
    } finally {
      Object.assign(cached, before);
      spy.mockRestore();
    }
  });
});
