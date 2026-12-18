import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { baseUrl, env, trustedOrigins } from "@/lib/env";

const e = env();

/**
 * Better Auth: email + password, sessions stored in the database (revocable),
 * HTTP-only cookies, database-backed rate limits. Account status and roles live
 * in our own tables and are checked by src/lib/auth/viewer.ts.
 */
export const auth = betterAuth({
  appName: "SMA by Shenal",
  baseURL: baseUrl(e),
  // A fixed development secret keeps local sessions working; production requires a real one (see env.ts).
  secret: e.BETTER_AUTH_SECRET ?? "development-only-secret-not-for-production-use",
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
      await sendEmail({
        to: user.email,
        subject: "Reset your SMA password",
        text: `Hello ${user.name},\n\nUse this link within one hour to choose a new password:\n${url}\n\nIf you did not ask for this, you can ignore this email.`,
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
  plugins: [nextCookies()],
});

export type Session = typeof auth.$Infer.Session;
