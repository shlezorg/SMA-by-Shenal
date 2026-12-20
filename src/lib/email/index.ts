import nodemailer, { type Transporter } from "nodemailer";
import { site } from "@/config/site";
import { env, type Env } from "@/lib/env";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
}

/**
 * Sends transactional email through Resend (RESEND_API_KEY) or, failing that,
 * SMTP such as a Gmail account with an app password (SMTP_USER + SMTP_PASSWORD).
 * Without either (local development and tests), messages are kept in an
 * in-memory outbox and logged, so flows can still be exercised.
 * In production without either, sending fails loudly instead of pretending.
 */
const outbox: EmailMessage[] = [];

export function devOutbox(): readonly EmailMessage[] {
  return outbox;
}

export function clearDevOutbox() {
  outbox.length = 0;
}

export type EmailProvider = "resend" | "smtp" | null;

export function emailProvider(e: Env = env()): EmailProvider {
  if (e.RESEND_API_KEY) return "resend";
  if (e.SMTP_USER && e.SMTP_PASSWORD) return "smtp";
  return null;
}

export function emailConfigured(): boolean {
  return emailProvider() !== null;
}

/** SMTP settings; Gmail's defaults when no host is given. */
export function smtpOptions(e: Env) {
  const host = e.SMTP_HOST ?? "smtp.gmail.com";
  const port = e.SMTP_PORT ?? 465;
  return {
    host,
    port,
    secure: port === 465,
    auth: { user: e.SMTP_USER!, pass: e.SMTP_PASSWORD! },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  };
}

/** The From header: EMAIL_FROM, or the academy's name with the SMTP account's address. */
export function fromAddress(e: Env): string {
  if (e.EMAIL_FROM) return e.EMAIL_FROM;
  return `${site.name} <${e.SMTP_USER}>`;
}

let transporter: Transporter | undefined;

export async function sendEmail(message: EmailMessage): Promise<void> {
  const e = env();
  const provider = emailProvider(e);

  if (provider === null) {
    if (e.NODE_ENV === "production") {
      throw new Error("Email is not configured: set SMTP_USER and SMTP_PASSWORD (Gmail), or RESEND_API_KEY and EMAIL_FROM.");
    }
    outbox.push(message);
    if (e.NODE_ENV === "development") {
      console.info(`[email:dev] to=${message.to} subject="${message.subject}"\n${message.text}`);
    }
    return;
  }

  if (provider === "smtp") {
    transporter ??= nodemailer.createTransport(smtpOptions(e));
    try {
      await transporter.sendMail({ from: fromAddress(e), to: message.to, subject: message.subject, text: message.text });
    } catch (err) {
      // Don't echo the provider's message: it can include the account name.
      const code = err && typeof err === "object" && "code" in err ? String(err.code) : "unknown";
      throw new Error(`Could not send email through the email server (${code}).`);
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
