"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth/server";
import { db } from "@/lib/db";
import { hitRateLimit } from "@/lib/rate-limit";
import {
  firstErrors,
  formToRegistration,
  registerStudent,
  registrationSchema,
  type FieldErrors,
} from "@/modules/accounts/registration";

export interface RegisterState {
  errors: FieldErrors;
  values: Record<string, string>;
  /** Counts submissions, so the form can remount selects React's form reset doesn't restore. */
  attempt?: number;
}

function clientIp(h: Headers): string {
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

export async function registerAction(prev: RegisterState, form: FormData): Promise<RegisterState> {
  const state = await register(form);
  return { ...state, attempt: (prev.attempt ?? 0) + 1 };
}

async function register(form: FormData): Promise<RegisterState> {
  const h = await headers();
  const ip = clientIp(h);
  const raw = formToRegistration(form);
  const values = Object.fromEntries(
    Object.entries(raw).filter(([k, v]) => typeof v === "string" && !k.toLowerCase().includes("password")),
  ) as Record<string, string>;

  // Fix-the-form mistakes don't count towards the limit; only real attempts do.
  const precheck = registrationSchema.safeParse(raw);
  if (!precheck.success) return { values, errors: firstErrors(precheck.error) };

  const limit = await hitRateLimit(db, `register:${ip}`, 5, 600);
  if (!limit.allowed) {
    return { values, errors: { form: `Too many registrations from this connection. Try again in ${Math.ceil(limit.retryAfterSec / 60)} minutes.` } };
  }

  const result = await registerStudent(
    db,
    async ({ name, email, password }) => {
      const res = await getAuth().api.signUpEmail({ body: { name, email, password }, headers: h });
      return { userId: res.user.id };
    },
    raw,
    { ipAddress: ip, userAgent: h.get("user-agent") ?? undefined },
  );

  if (!result.ok) return { values, errors: result.errors };
  redirect("/account?registered=1");
}
