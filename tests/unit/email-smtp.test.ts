import { createServer, type Server, type Socket } from "node:net";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

/** A tiny SMTP server that accepts any login and records what it receives. */
function fakeSmtp() {
  const received: { auth: string[]; from: string; to: string[]; data: string }[] = [];
  const server: Server = createServer((sock: Socket) => {
    let mail = { auth: [] as string[], from: "", to: [] as string[], data: "" };
    let inData = false;
    let buf = "";
    sock.write("220 fake ESMTP\r\n");
    sock.on("data", (chunk) => {
      buf += chunk.toString();
      let i: number;
      while ((i = buf.indexOf("\r\n")) >= 0) {
        const line = buf.slice(0, i);
        buf = buf.slice(i + 2);
        if (inData) {
          if (line === ".") {
            inData = false;
            received.push(mail);
            mail = { auth: mail.auth, from: "", to: [], data: "" };
            sock.write("250 OK queued\r\n");
          } else mail.data += line + "\n";
          continue;
        }
        const cmd = line.toUpperCase();
        if (cmd.startsWith("EHLO")) sock.write("250-fake\r\n250 AUTH PLAIN LOGIN\r\n");
        else if (cmd.startsWith("AUTH PLAIN")) {
          mail.auth = Buffer.from(line.split(" ")[2] ?? "", "base64").toString().split("\0").filter(Boolean);
          sock.write("235 Authenticated\r\n");
        } else if (cmd.startsWith("MAIL FROM")) {
          mail.from = line;
          sock.write("250 OK\r\n");
        } else if (cmd.startsWith("RCPT TO")) {
          mail.to.push(line);
          sock.write("250 OK\r\n");
        } else if (cmd === "DATA") {
          inData = true;
          sock.write("354 go\r\n");
        } else if (cmd === "QUIT") {
          sock.end("221 bye\r\n");
        } else sock.write("250 OK\r\n");
      }
    });
  });
  return { server, received };
}

const smtp = fakeSmtp();
let port = 0;
beforeAll(async () => {
  await new Promise<void>((r) => smtp.server.listen(0, "127.0.0.1", r));
  port = (smtp.server.address() as { port: number }).port;
});
afterAll(() => new Promise<void>((r) => smtp.server.close(() => r())));
afterEach(() => vi.unstubAllEnvs());

async function load(vars: Record<string, string>) {
  vi.resetModules();
  for (const [k, v] of Object.entries({ DATABASE_URL: "postgresql://u:p@localhost:5432/x", RESEND_API_KEY: "", EMAIL_FROM: "", ...vars })) vi.stubEnv(k, v);
  return { email: await import("@/lib/email"), env: (await import("@/lib/env")).env };
}

describe("SMTP (Gmail) email", () => {
  it("defaults to Gmail's server with TLS on port 465 and the academy name as sender", async () => {
    const { email, env } = await load({ SMTP_USER: "academy@gmail.com", SMTP_PASSWORD: "abcd efgh ijkl mnop" });
    expect(email.emailProvider()).toBe("smtp");
    expect(email.smtpOptions(env())).toMatchObject({ host: "smtp.gmail.com", port: 465, secure: true });
    expect(email.fromAddress(env())).toBe("SMA by Shenal <academy@gmail.com>");
  });

  it("prefers Resend when both are configured", async () => {
    const { email } = await load({ SMTP_USER: "a@gmail.com", SMTP_PASSWORD: "x", RESEND_API_KEY: "re_x", EMAIL_FROM: "SMA <no-reply@example.com>" });
    expect(email.emailProvider()).toBe("resend");
  });

  it("requires user and password together", async () => {
    const { env } = await load({ SMTP_USER: "a@gmail.com" });
    expect(() => env()).toThrow(/SMTP_PASSWORD/);
  });

  it("logs in and delivers the message", async () => {
    const { email } = await load({
      NODE_ENV: "production",
      SMTP_USER: "academy@gmail.com",
      SMTP_PASSWORD: "app-password",
      SMTP_HOST: "127.0.0.1",
      SMTP_PORT: String(port),
    });
    await email.sendEmail({ to: "student@example.test", subject: "Your account is approved", text: "Welcome." });
    const m = smtp.received.at(-1)!;
    expect(m.auth).toEqual(["academy@gmail.com", "app-password"]);
    expect(m.from).toContain("academy@gmail.com");
    expect(m.to).toEqual(["RCPT TO:<student@example.test>"]);
    expect(m.data).toMatch(/Subject: Your account is approved/);
    expect(m.data).toMatch(/Welcome\./);
  });

  it("fails clearly without echoing server details when the server is unreachable", async () => {
    const { email } = await load({ NODE_ENV: "production", SMTP_USER: "a@gmail.com", SMTP_PASSWORD: "x", SMTP_HOST: "127.0.0.1", SMTP_PORT: "1" });
    await expect(email.sendEmail({ to: "s@example.test", subject: "s", text: "t" })).rejects.toThrow(/^Could not send email through the email server \(\w+\)\.$/);
  });
});
