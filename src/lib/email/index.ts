import { env } from "@/lib/env";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
}

/**
 * Sends transactional email through Resend when RESEND_API_KEY is set.
 * Without it (local development and tests), messages are kept in an
 * in-memory outbox and logged, so flows can still be exercised.
 * In production without a key, sending fails loudly instead of pretending.
 */
const outbox: EmailMessage[] = [];

export function devOutbox(): readonly EmailMessage[] {
  return outbox;
}

export function clearDevOutbox() {
  outbox.length = 0;
}

export function emailConfigured(): boolean {
  return !!env().RESEND_API_KEY;
}

export async function sendEmail(message: EmailMessage): Promise<void> {
  const e = env();
  if (!e.RESEND_API_KEY) {
    if (e.NODE_ENV === "production") {
      throw new Error("Email is not configured: set RESEND_API_KEY and EMAIL_FROM.");
    }
    outbox.push(message);
    if (e.NODE_ENV === "development") {
      console.info(`[email:dev] to=${message.to} subject="${message.subject}"\n${message.text}`);
    }
    return;
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${e.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: e.EMAIL_FROM, to: [message.to], subject: message.subject, text: message.text }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    throw new Error(`Email provider rejected the message (HTTP ${res.status}).`);
  }
}
