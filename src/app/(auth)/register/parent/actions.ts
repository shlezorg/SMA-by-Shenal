"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth/server";
import { db } from "@/lib/db";
import { hitRateLimit } from "@/lib/rate-limit";
import { parentRegistrationSchema, registerParent, type ParentFieldErrors } from "@/modules/accounts/parents";
import { firstErrors } from "@/modules/accounts/registration";

export interface ParentRegisterState {
  errors: ParentFieldErrors;
  values: Record<string, string>;
  /** Counts submissions, so the form can remount fields React's form reset doesn't restore. */
  attempt?: number;
}

function clientIp(h: Headers): string {
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

export async function registerParentAction(prev: ParentRegisterState, form: FormData): Promise<ParentRegisterState> {
  const state = await register(form);
  return { ...state, attempt: (prev.attempt ?? 0) + 1 };
}

async function register(form: FormData): Promise<ParentRegisterState> {
  const h = await headers();
  const ip = clientIp(h);
  const get = (k: string) => (typeof form.get(k) === "string" ? (form.get(k) as string) : undefined);
  const raw = {
    name: get("name"),
    email: get("email"),
    phone: get("phone"),
    password: get("password"),
    confirmPassword: get("confirmPassword"),
    studentCode: get("studentCode"),
    studentName: get("studentName"),
    relationship: get("relationship"),
    acceptTerms: form.get("acceptTerms") === "on" ? true : undefined,
  };
  const values = Object.fromEntries(Object.entries(raw).filter(([k, v]) => typeof v === "string" && !k.toLowerCase().includes("password"))) as Record<string, string>;
  if (raw.acceptTerms) values.acceptTerms = "on";

  const precheck = parentRegistrationSchema.safeParse(raw);
  if (!precheck.success) return { values, errors: firstErrors(precheck.error) as ParentFieldErrors };

  // Also limits guessing student codes: each attempt counts.
  const limit = await hitRateLimit(db, `register-parent:${ip}`, 5, 600);
  if (!limit.allowed) {
    return { values, errors: { form: `Too many attempts from this connection. Try again in ${Math.ceil(limit.retryAfterSec / 60)} minutes.` } };
  }

  const result = await registerParent(
    db,
    async ({ name, email, password }) => {
      const res = await getAuth().api.signUpEmail({ body: { name, email, password }, headers: h });
      return { userId: res.user.id };
    },
    raw,
    { ipAddress: ip, userAgent: h.get("user-agent") ?? undefined },
  );
  if (!result.ok) return { values, errors: result.errors };
  redirect("/account?registered=parent");
}
