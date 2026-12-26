import { z } from "zod";

/**
 * Environment variables, validated once at first use. Anything secret is read
 * only on the server. See docs/environment.md for what each one is for.
 */
/** Treats empty strings (as left by copying .env.example) as unset. */
const opt = <T extends z.ZodTypeAny>(t: T) => z.preprocess((v) => (v === "" ? undefined : v), t.optional());

const schema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    DATABASE_URL: z.string().url(),
    BETTER_AUTH_SECRET: opt(z.string().min(32)),
    BETTER_AUTH_URL: opt(z.string().url()),
    VERCEL_ENV: opt(z.string()),
    VERCEL_URL: opt(z.string()),
    VERCEL_BRANCH_URL: opt(z.string()),
    VERCEL_PROJECT_PRODUCTION_URL: opt(z.string()),
    RESEND_API_KEY: opt(z.string()),
    EMAIL_FROM: opt(z.string()),
    // SMTP, e.g. a Gmail account with an app password. Used when RESEND_API_KEY isn't set.
    SMTP_USER: opt(z.string()),
    SMTP_PASSWORD: opt(z.string()),
    SMTP_HOST: opt(z.string()),
    SMTP_PORT: opt(z.coerce.number().int().positive()),
    // Anthropic API for the teacher's "Generate with AI" question tool. Leave unset to switch it off.
    ANTHROPIC_API_KEY: opt(z.string().min(20)),
    /** Model used for question generation. Defaults to claude-opus-5-5. */
    AI_MODEL: opt(z.string()),
    /** Questions a teacher may generate per 24 hours (admins are limited too). Default 100. */
    AI_DAILY_QUESTION_LIMIT: opt(z.coerce.number().int().min(1).max(5000)),
    // Cloudflare R2 (S3-compatible) for lesson files. All four, or none.
    R2_ACCOUNT_ID: opt(z.string().regex(/^[a-f0-9]{32}$/, "must be the 32-character Cloudflare account ID")),
    R2_ACCESS_KEY_ID: opt(z.string()),
    R2_SECRET_ACCESS_KEY: opt(z.string()),
    R2_BUCKET: opt(z.string().regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/, "must be a valid bucket name")),
    /** Overrides the R2 endpoint, e.g. a local S3-compatible server in tests. */
    R2_ENDPOINT: opt(z.string().url()),
    // PayHere online payments. Both, or none (then students use the manual request flow).
    PAYHERE_MERCHANT_ID: opt(z.string().regex(/^\d+$/, "must be the numeric merchant ID")),
    PAYHERE_MERCHANT_SECRET: opt(z.string().min(8)),
    /** "true" (default) uses sandbox.payhere.lk with test cards; set "false" for real money. */
    PAYHERE_SANDBOX: opt(z.enum(["true", "false"])),
    // Zoom Server-to-Server OAuth app. All three, or none (then teachers paste a join link).
    ZOOM_ACCOUNT_ID: opt(z.string()),
    ZOOM_CLIENT_ID: opt(z.string()),
    ZOOM_CLIENT_SECRET: opt(z.string()),
    /** Secret token of the Zoom app's event subscription; switches on /api/zoom/webhook. */
    ZOOM_WEBHOOK_SECRET: opt(z.string()),
  })
  .superRefine((v, ctx) => {
    for (const group of [
      ["PAYHERE_MERCHANT_ID", "PAYHERE_MERCHANT_SECRET"],
      ["ZOOM_ACCOUNT_ID", "ZOOM_CLIENT_ID", "ZOOM_CLIENT_SECRET"],
    ] as const) {
      if (group.some((k) => v[k]) && !group.every((k) => v[k])) {
        for (const k of group) if (!v[k]) ctx.addIssue({ code: "custom", path: [k], message: `is required when ${group.find((g) => v[g])} is set` });
      }
    }
    const r2 = ["R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"] as const;
    const r2Set = r2.filter((k) => v[k]);
    if (r2Set.length > 0 && r2Set.length < r2.length) {
      for (const k of r2) if (!v[k]) ctx.addIssue({ code: "custom", path: [k], message: "is required when any R2 setting is set" });
    }
    if (r2Set.length === r2.length && !v.R2_ACCOUNT_ID && !v.R2_ENDPOINT) {
      ctx.addIssue({ code: "custom", path: ["R2_ACCOUNT_ID"], message: "is required when R2 is configured" });
    }
    if (!!v.SMTP_USER !== !!v.SMTP_PASSWORD) {
      ctx.addIssue({ code: "custom", path: [v.SMTP_USER ? "SMTP_PASSWORD" : "SMTP_USER"], message: "SMTP_USER and SMTP_PASSWORD go together" });
    }
    if (v.RESEND_API_KEY && !v.EMAIL_FROM) {
      ctx.addIssue({ code: "custom", path: ["EMAIL_FROM"], message: "is required when RESEND_API_KEY is set" });
    }
  });

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

export function env(): Env {
  if (!cached) {
    const parsed = schema.safeParse(process.env);
    if (!parsed.success) {
      const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
      throw new Error(`Invalid environment configuration:\n${issues.join("\n")}`);
    }
    cached = parsed.data;
  }
  return cached;
}

/**
 * The secret that signs sessions. Required in production, but checked only when
 * sign-in is used (see src/lib/auth/server.ts), so a missing secret breaks
 * logging in with a clear error instead of every page that reads the database.
 */
export function authSecret(e: Env = env()): string {
  if (e.BETTER_AUTH_SECRET) return e.BETTER_AUTH_SECRET;
  // `next build` itself does not sign anyone in, so it does not need the secret.
  const building = process.env.NEXT_PHASE === "phase-production-build";
  if (e.NODE_ENV === "production" && !building) {
    throw new Error(
      "BETTER_AUTH_SECRET is not set. Add it in Vercel (Settings > Environment Variables) and redeploy: see docs/environment.md.",
    );
  }
  // A fixed development secret keeps local sessions working (and lets `next build` run).
  return "development-only-secret-not-for-production-use";
}

/** Origins allowed to call the auth API: the configured URL plus Vercel's deployment URLs. */
export function trustedOrigins(e: Env = env()): string[] {
  const list = [e.BETTER_AUTH_URL];
  for (const host of [e.VERCEL_URL, e.VERCEL_BRANCH_URL, e.VERCEL_PROJECT_PRODUCTION_URL]) {
    if (host) list.push(`https://${host}`);
  }
  if (e.NODE_ENV !== "production") list.push("http://localhost:3000");
  return [...new Set(list.filter((x): x is string => !!x))];
}

/** Public base URL used in emailed links. Falls back to Vercel's deployment URL. */
export function baseUrl(e: Env = env()): string | undefined {
  if (e.BETTER_AUTH_URL) return e.BETTER_AUTH_URL;
  if (e.VERCEL_ENV === "production" && e.VERCEL_PROJECT_PRODUCTION_URL) return `https://${e.VERCEL_PROJECT_PRODUCTION_URL}`;
  if (e.VERCEL_URL) return `https://${e.VERCEL_URL}`;
  return e.NODE_ENV === "production" ? undefined : "http://localhost:3000";
}
