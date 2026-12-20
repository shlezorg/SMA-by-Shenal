import { sendAccountEmail } from "./account-emails";
import { randomInt } from "node:crypto";
import { z } from "zod";
import { POLICY_VERSION } from "@/config/legal";
import type { PrismaClient } from "@/generated/prisma/client";

export const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[0-9 ()-]{9,20}$/, "Enter a phone number with 9 to 15 digits, for example 077 123 4567.")
  .refine((v) => v.replace(/\D/g, "").length >= 9 && v.replace(/\D/g, "").length <= 15, {
    message: "Enter a phone number with 9 to 15 digits, for example 077 123 4567.",
  });

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : undefined));

export const registrationSchema = z
  .object({
    name: z.string().trim().min(2, "Enter the student's full name.").max(120),
    email: z.string().trim().toLowerCase().email("Enter an email address like name@example.com."),
    password: z
      .string()
      .min(8, "Use at least 8 characters.")
      .max(128, "Use at most 128 characters."),
    confirmPassword: z.string(),
    gradeLevel: z.coerce.number().int("Choose a grade.").min(1, "Choose a grade.").max(13, "Choose a grade."),
    medium: z.enum(["SINHALA", "ENGLISH"], { message: "Choose a medium." }),
    dateOfBirth: z
      .string()
      .optional()
      .transform((v) => (v ? v : undefined))
      .refine((v) => !v || !Number.isNaN(Date.parse(v)), "Enter a valid date.")
      .refine((v) => !v || new Date(v) < new Date(), "Date of birth must be in the past."),
    school: optionalText(160),
    guardianName: z.string().trim().min(2, "Enter the parent or guardian's name.").max(120),
    guardianPhone: phoneSchema,
    guardianEmail: z
      .string()
      .trim()
      .toLowerCase()
      .optional()
      .transform((v) => (v ? v : undefined))
      .refine((v) => !v || z.string().email().safeParse(v).success, "Enter a valid email address."),
    acceptTerms: z.literal(true, { message: "You must accept the terms and privacy policy." }),
    guardianConsent: z.literal(true, { message: "A parent or guardian must give consent." }),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "The passwords do not match.",
    // Check this even when other fields have errors, so people see every problem at once.
    when: (payload) => {
      const v = payload.value as { password?: unknown; confirmPassword?: unknown };
      return typeof v.password === "string" && typeof v.confirmPassword === "string";
    },
  });

export type RegistrationInput = z.infer<typeof registrationSchema>;
export type FieldErrors = Partial<Record<keyof RegistrationInput | "form", string>>;

/** Converts submitted form data into the shape the schema expects. */
export function formToRegistration(form: FormData): Record<string, unknown> {
  const get = (k: string) => {
    const v = form.get(k);
    return typeof v === "string" ? v : undefined;
  };
  return {
    name: get("name"),
    email: get("email"),
    password: get("password"),
    confirmPassword: get("confirmPassword"),
    gradeLevel: get("gradeLevel"),
    medium: get("medium"),
    dateOfBirth: get("dateOfBirth"),
    school: get("school"),
    guardianName: get("guardianName"),
    guardianPhone: get("guardianPhone"),
    guardianEmail: get("guardianEmail"),
    acceptTerms: form.get("acceptTerms") === "on" ? true : undefined,
    guardianConsent: form.get("guardianConsent") === "on" ? true : undefined,
  };
}

export function firstErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = (issue.path[0] ?? "form") as keyof FieldErrors;
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function makeStudentCode(now = new Date()): string {
  const yy = String(now.getUTCFullYear()).slice(-2);
  let s = "";
  for (let i = 0; i < 5; i++) s += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return `SMA-${yy}-${s}`;
}

type Db = Pick<PrismaClient, "$transaction" | "grade" | "user">;

export interface SignUp {
  (input: { name: string; email: string; password: string }): Promise<{ userId: string }>;
}

export type RegistrationResult = { ok: true; userId: string } | { ok: false; errors: FieldErrors };

/**
 * Registers a student account in PENDING status with guardian details and
 * consent records. The account gets no permissions until an admin approves it.
 * `signUp` creates the credential (Better Auth); everything else is written in
 * one transaction, and the credential is removed again if that fails.
 */
export async function registerStudent(
  db: Db,
  signUp: SignUp,
  raw: unknown,
  meta: { ipAddress?: string; userAgent?: string } = {},
): Promise<RegistrationResult> {
  const parsed = registrationSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, errors: firstErrors(parsed.error) };
  const input = parsed.data;

  const grade = await db.grade.findUnique({ where: { level: input.gradeLevel } });
  if (!grade || !grade.isActive) return { ok: false, errors: { gradeLevel: "Choose a grade from the list." } };

  let userId: string;
  try {
    ({ userId } = await signUp({ name: input.name, email: input.email, password: input.password }));
  } catch {
    // Same message whether the email exists or not, to avoid revealing accounts.
    return {
      ok: false,
      errors: { email: "This email can't be used to register. If you already have an account, log in or reset your password." },
    };
  }

  try {
    await db.$transaction(async (tx) => {
      await tx.user.update({ where: { id: userId }, data: { status: "PENDING" } });
      await tx.userRole.create({ data: { userId, role: "STUDENT" } });

      let created = false;
      for (let attempt = 0; attempt < 5 && !created; attempt++) {
        const code = makeStudentCode();
        const clash = await tx.studentProfile.findUnique({ where: { studentCode: code }, select: { userId: true } });
        if (clash) continue;
        await tx.studentProfile.create({
          data: {
            userId,
            studentCode: code,
            gradeId: grade.id,
            medium: input.medium,
            dateOfBirth: input.dateOfBirth ? new Date(input.dateOfBirth) : null,
            school: input.school,
            guardianName: input.guardianName,
            guardianPhone: input.guardianPhone,
            guardianEmail: input.guardianEmail,
          },
        });
        created = true;
      }
      if (!created) throw new Error("Could not allocate a student code");

      const consent = { subjectId: userId, version: POLICY_VERSION, ipAddress: meta.ipAddress, userAgent: meta.userAgent };
      await tx.consentRecord.createMany({
        data: [
          { ...consent, type: "TERMS", givenById: userId },
          { ...consent, type: "PRIVACY", givenById: userId },
          // The guardian has no account yet; their details are on the student profile.
          { ...consent, type: "GUARDIAN_CONSENT", givenById: null },
        ],
      });

      await tx.auditLog.create({
        data: {
          actorId: userId,
          action: "user.register",
          entityType: "user",
          entityId: userId,
          after: { role: "STUDENT", grade: grade.level, medium: input.medium },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      });
    });
  } catch (err) {
    await db.user.delete({ where: { id: userId } }).catch(() => undefined);
    throw err;
  }

  await sendAccountEmail([input.email, input.guardianEmail], "student-registered", { name: input.name });
  return { ok: true, userId };
}
