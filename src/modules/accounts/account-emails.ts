import { site } from "@/config/site";
import { sendEmail } from "@/lib/email";
import { baseUrl } from "@/lib/env";

/**
 * Emails about an account's registration and approval.
 *
 * These are a courtesy on top of the in-app notifications, so they are best
 * effort: if email isn't configured or the provider fails, the error is logged
 * and the registration or decision still goes through.
 */
export type AccountEmailKind =
  | "student-registered"
  | "parent-registered"
  | "student-approved"
  | "student-rejected"
  | "link-approved"
  | "link-rejected";

interface Vars {
  name: string;
  childName?: string;
}

function compose(kind: AccountEmailKind, v: Vars): { subject: string; body: string } {
  const login = baseUrl() ? `${baseUrl()}/login` : "the SMA by Shenal website";
  const contact = `${site.contact.phoneDisplay} (phone or WhatsApp)`;
  switch (kind) {
    case "student-registered":
      return {
        subject: `We received your registration – ${site.name}`,
        body: `Thank you for registering with ${site.name}.\n\nThe academy will review the registration for ${v.name} and activate the account. We'll email you when it's ready; until then you can log in and see your status at ${login}.\n\nQuestions? Call ${contact}.`,
      };
    case "parent-registered":
      return {
        subject: `We received your parent account request – ${site.name}`,
        body: `Thank you, ${v.name}. The academy will check your details against ${v.childName ?? "your child"}'s registration and link the accounts. We may call you to confirm. We'll email you when it's done.\n\nQuestions? Call ${contact}.`,
      };
    case "student-approved":
      return {
        subject: `Your account is approved – ${site.name}`,
        body: `Good news: the account for ${v.name} is now active. Log in at ${login} to choose a course and start learning.\n\n${site.motto}`,
      };
    case "student-rejected":
      return {
        subject: `About your registration – ${site.name}`,
        body: `The registration for ${v.name} was not approved. If you think this is a mistake, please contact the academy on ${contact}.`,
      };
    case "link-approved":
      return {
        subject: `You're now linked to ${v.childName} – ${site.name}`,
        body: `Hello ${v.name}, your parent account is now linked to ${v.childName}. Log in at ${login} to follow their courses and progress.`,
      };
    case "link-rejected":
      return {
        subject: `About your parent account request – ${site.name}`,
        body: `Hello ${v.name}, your request to link to ${v.childName} was not approved. If you think this is a mistake, please contact the academy on ${contact}.`,
      };
  }
}

/** Sends one account email to each distinct address. Returns how many were sent. */
export async function sendAccountEmail(to: (string | null | undefined)[], kind: AccountEmailKind, vars: Vars): Promise<number> {
  const { subject, body } = compose(kind, vars);
  const addresses = [...new Set(to.filter((a): a is string => !!a).map((a) => a.trim().toLowerCase()))];
  let sent = 0;
  for (const address of addresses) {
    try {
      await sendEmail({ to: address, subject, text: body });
      sent += 1;
    } catch (err) {
      console.error(`[email] ${kind} to one recipient failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return sent;
}
