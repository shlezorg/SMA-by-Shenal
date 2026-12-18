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
  })
  .superRefine((v, ctx) => {
    // Required when the app runs in production; `next build` itself does not need it.
    const building = process.env.NEXT_PHASE === "phase-production-build";
    if (v.NODE_ENV === "production" && !building && !v.BETTER_AUTH_SECRET) {
      ctx.addIssue({ code: "custom", path: ["BETTER_AUTH_SECRET"], message: "is required in production" });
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
