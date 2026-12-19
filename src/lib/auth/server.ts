import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { recordEmailError } from "./email-outcome";
import { authSecret, baseUrl, env, trustedOrigins } from "@/lib/env";

/**
 * Better Auth: email + password, sessions stored in the database (revocable),
 * HTTP-only cookies, database-backed rate limits. Account status and roles live
 * in our own tables and are checked by src/lib/auth/viewer.ts.
 */
function createAuth() {
  const e = env();
  return betterAuth({
    appName: "SMA by Shenal",
    baseURL: baseUrl(e),
    // Throws in production when BETTER_AUTH_SECRET is missing (see env.ts).
    secret: authSecret(e),
    trustedOrigins: trustedOrigins(e),
    database: prismaAdapter(db, { provider: "postgresql" }),
    advanced: {
      database: { generateId: "uuid" },
      cookiePrefix: "sma",
      useSecureCookies: e.NODE_ENV === "production",
    },
    user: {
      additionalFields: {
        // Never settable by the client at sign-up: status and roles are managed on the server.
        status: { type: "string", required: false, input: false, defaultValue: "PENDING" },
        preferredLang: { type: "string", required: false, input: false, defaultValue: "en" },
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7, // 7 days
      updateAge: 60 * 60 * 24, // refresh expiry once a day of activity
    },
    emailAndPassword: {
      enabled: true,
      // Sign-up happens through our registration action, which also records consent.
      disableSignUp: false,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      autoSignIn: true,
      revokeSessionsOnPasswordReset: true,
      resetPasswordTokenExpiresIn: 60 * 60, // 1 hour
      sendResetPassword: async ({ user, url }) => {
        // Staff accounts created by an admin have no password yet: the same
        // one-time link lets them choose their first one.
        const hasPassword = await db.account.count({ where: { userId: user.id, providerId: "credential" } });
        await sendEmail(
          hasPassword
            ? {
                to: user.email,
                subject: "Reset your SMA password",
                text: `Hello ${user.name},\n\nUse this link within one hour to choose a new password:\n${url}\n\nIf you did not ask for this, you can ignore this email.`,
              }
            : {
                to: user.email,
                subject: "Your SMA by Shenal staff account",
                text: `Hello ${user.name},\n\nAn account has been created for you on the SMA by Shenal learning platform. Use this link within one hour to choose your password:\n${url}\n\nIf the link has expired, ask the academy to send a new one.`,
              },
        ).catch((err: unknown) => {
          recordEmailError(err);
          throw err;
        });
      },
    },
    rateLimit: {
      enabled: e.NODE_ENV !== "test" || process.env.AUTH_RATE_LIMIT_IN_TESTS === "1",
      storage: "database",
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        "/sign-up/email": { window: 60 * 10, max: 5 },
        "/request-password-reset": { window: 60 * 10, max: 3 },
        "/reset-password": { window: 60 * 10, max: 5 },
      },
    },
    databaseHooks: {
      session: {
        create: {
          // Every sign-in creates a session; record it so admins can see when an account was last used.
          after: async (session) => {
            await db.user.update({ where: { id: session.userId }, data: { lastLoginAt: new Date() } }).catch(() => undefined);
          },
        },
      },
    },
    plugins: [nextCookies()],
  });
}

let instance: ReturnType<typeof createAuth> | undefined;

/**
 * The auth server, created on first use rather than at import. Pages that only
 * import a sign-in action (such as /register) then still render when auth is
 * misconfigured; the error surfaces when someone actually signs in.
 */
export function getAuth() {
  return (instance ??= createAuth());
}

export type Session = ReturnType<typeof createAuth>["$Infer"]["Session"];
