import { z } from "zod";
import type { PrismaClient } from "@/generated/prisma/client";
import type { EnquiryStatus, EnquiryTopic } from "@/generated/prisma/enums";
import { requirePermission, type Viewer } from "@/lib/auth/permissions";
import { phoneSchema } from "@/modules/accounts/registration";

export const ENQUIRY_TOPICS: { value: EnquiryTopic; label: string }[] = [
  { value: "GENERAL", label: "General question" },
  { value: "ENROLMENT", label: "Joining a class" },
  { value: "FEES", label: "Fees and payments" },
  { value: "TECHNICAL", label: "Website or login problem" },
  { value: "OTHER", label: "Something else" },
];

export const enquirySchema = z.object({
  name: z.string().trim().min(2, "Enter your name.").max(120, "Use 120 characters or fewer."),
  email: z.string().trim().toLowerCase().email("Enter an email address like name@example.com.").max(254),
  phone: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : undefined))
    .pipe(phoneSchema.optional()),
  topic: z.enum(["GENERAL", "ENROLMENT", "FEES", "TECHNICAL", "OTHER"], { message: "Choose a topic." }),
  message: z
    .string()
    .trim()
    .min(10, "Write at least 10 characters so we can help.")
    .max(4000, "Keep the message under 4,000 characters."),
  // Honeypot: a hidden field people never fill in. Bots that do are dropped silently.
  website: z.string().max(500).optional(),
});

export type EnquiryInput = z.infer<typeof enquirySchema>;
export type EnquiryErrors = Partial<Record<keyof EnquiryInput | "form", string>>;

export function formToEnquiry(form: FormData) {
  const get = (k: string) => {
    const v = form.get(k);
    return typeof v === "string" ? v : undefined;
  };
  return {
    name: get("name"),
    email: get("email"),
    phone: get("phone"),
    topic: get("topic"),
    message: get("message"),
    website: get("website"),
  };
}

export function enquiryErrors(error: z.ZodError): EnquiryErrors {
  const out: EnquiryErrors = {};
  for (const issue of error.issues) {
    const key = (issue.path[0] ?? "form") as keyof EnquiryErrors;
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

type Db = Pick<PrismaClient, "enquiry" | "$transaction">;

/**
 * Stores a contact-form message. Returns `stored: false` for honeypot hits,
 * which the caller treats as success so bots get no signal.
 */
export async function submitEnquiry(
  db: Pick<PrismaClient, "enquiry">,
  input: EnquiryInput,
): Promise<{ stored: boolean }> {
  if (input.website) return { stored: false };
  await db.enquiry.create({
    data: { name: input.name, email: input.email, phone: input.phone, topic: input.topic, message: input.message },
  });
  return { stored: true };
}

export async function listEnquiries(
  db: Pick<PrismaClient, "enquiry">,
  viewer: Viewer | null,
  status: EnquiryStatus = "NEW",
) {
  requirePermission(viewer, "enquiries.manage");
  return db.enquiry.findMany({
    where: { status },
    orderBy: { createdAt: status === "NEW" ? "asc" : "desc" },
    take: 200,
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      topic: true,
      message: true,
      status: true,
      createdAt: true,
      handledAt: true,
      handledBy: { select: { name: true } },
    },
  });
}

export async function countNewEnquiries(db: Pick<PrismaClient, "enquiry">, viewer: Viewer | null) {
  requirePermission(viewer, "enquiries.manage");
  return db.enquiry.count({ where: { status: "NEW" } });
}

/** Marks an enquiry handled or spam, or reopens it. Audited. */
export async function setEnquiryStatus(db: Db, viewer: Viewer | null, id: string, status: EnquiryStatus) {
  requirePermission(viewer, "enquiries.manage");
  return db.$transaction(async (tx) => {
    const current = await tx.enquiry.findUnique({ where: { id }, select: { status: true } });
    if (!current) return { changed: false as const };
    if (current.status === status) return { changed: false as const };
    await tx.enquiry.update({
      where: { id },
      data:
        status === "NEW"
          ? { status, handledAt: null, handledById: null }
          : { status, handledAt: new Date(), handledById: viewer.id },
    });
    await tx.auditLog.create({
      data: {
        actorId: viewer.id,
        action: "enquiry.status",
        entityType: "enquiry",
        entityId: id,
        before: { status: current.status },
        after: { status },
      },
    });
    return { changed: true as const };
  });
}
