"use server";

import { headers } from "next/headers";
import { db } from "@/lib/db";
import { hitRateLimit } from "@/lib/rate-limit";
import { enquiryErrors, enquirySchema, formToEnquiry, submitEnquiry, type EnquiryErrors } from "@/modules/public/enquiries";

export interface ContactState {
  sent: boolean;
  errors: EnquiryErrors;
  values: Record<string, string>;
}

export async function contactAction(_prev: ContactState, form: FormData): Promise<ContactState> {
  const raw = formToEnquiry(form);
  const values = Object.fromEntries(
    Object.entries(raw).filter(([k, v]) => typeof v === "string" && k !== "website"),
  ) as Record<string, string>;

  const parsed = enquirySchema.safeParse(raw);
  if (!parsed.success) return { sent: false, values, errors: enquiryErrors(parsed.error) };

  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
  const limit = await hitRateLimit(db, `contact:${ip}`, 5, 3600);
  if (!limit.allowed) {
    return {
      sent: false,
      values,
      errors: { form: `You have sent several messages already. Try again in ${Math.ceil(limit.retryAfterSec / 60)} minutes.` },
    };
  }

  await submitEnquiry(db, parsed.data);
  return { sent: true, values: {}, errors: {} };
}
