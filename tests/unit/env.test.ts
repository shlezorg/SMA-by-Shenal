import { afterEach, describe, expect, it, vi } from "vitest";

async function loadEnv(vars: Record<string, string | undefined>) {
  vi.resetModules();
  for (const [k, v] of Object.entries(vars)) vi.stubEnv(k, v as string);
  return import("@/lib/env");
}

afterEach(() => vi.unstubAllEnvs());

const base = { DATABASE_URL: "postgresql://u:p@localhost:5432/x" };

describe("environment validation", () => {
  it("requires BETTER_AUTH_SECRET when running in production", async () => {
    const { env } = await loadEnv({ ...base, NODE_ENV: "production", BETTER_AUTH_SECRET: "" });
    expect(() => env()).toThrow(/BETTER_AUTH_SECRET: is required in production/);
  });

  it("does not require it during `next build`", async () => {
    const { env } = await loadEnv({ ...base, NODE_ENV: "production", NEXT_PHASE: "phase-production-build" });
    expect(() => env()).not.toThrow();
  });

  it("rejects a short secret and treats empty strings as unset", async () => {
    const short = await loadEnv({ ...base, NODE_ENV: "development", BETTER_AUTH_SECRET: "too-short" });
    expect(() => short.env()).toThrow(/BETTER_AUTH_SECRET/);
    const empty = await loadEnv({ ...base, NODE_ENV: "development", BETTER_AUTH_SECRET: "", RESEND_API_KEY: "" });
    expect(empty.env().BETTER_AUTH_SECRET).toBeUndefined();
  });

  it("uses Vercel's production URL for emailed links in production", async () => {
    const { baseUrl, env } = await loadEnv({
      ...base,
      NODE_ENV: "production",
      BETTER_AUTH_SECRET: "x".repeat(40),
      BETTER_AUTH_URL: "",
      VERCEL_ENV: "production",
      VERCEL_PROJECT_PRODUCTION_URL: "sma.example.lk",
      VERCEL_URL: "sma-abc123.vercel.app",
    });
    expect(baseUrl(env())).toBe("https://sma.example.lk");
  });

  it("needs all Cloudflare R2 settings together, or none", async () => {
    const none = await loadEnv({ ...base, NODE_ENV: "development" });
    expect(none.env().R2_BUCKET).toBeUndefined();
    const partial = await loadEnv({ ...base, NODE_ENV: "development", R2_BUCKET: "sma-files" });
    expect(() => partial.env()).toThrow(/R2_ACCESS_KEY_ID/);
    const noAccount = await loadEnv({ ...base, NODE_ENV: "development", R2_BUCKET: "sma-files", R2_ACCESS_KEY_ID: "k", R2_SECRET_ACCESS_KEY: "s" });
    expect(() => noAccount.env()).toThrow(/R2_ACCOUNT_ID/);
    const badAccount = await loadEnv({ ...base, NODE_ENV: "development", R2_ACCOUNT_ID: "not-an-id" });
    expect(() => badAccount.env()).toThrow(/32-character/);
    const full = await loadEnv({
      ...base,
      NODE_ENV: "development",
      R2_ACCOUNT_ID: "a".repeat(32),
      R2_BUCKET: "sma-files",
      R2_ACCESS_KEY_ID: "k",
      R2_SECRET_ACCESS_KEY: "s",
    });
    expect(full.env().R2_BUCKET).toBe("sma-files");
  });
});
