import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Better Auth's HTTP rate limiter is off in tests by default; switch it on for this file.
vi.stubEnv("AUTH_RATE_LIMIT_IN_TESTS", "1");
vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");

const { getAuth } = await import("@/lib/auth/server");
const auth = getAuth();
const { db } = await import("@/lib/db");
const { resetDb } = await import("./helpers");

beforeAll(() => resetDb(db));
afterAll(() => db.$disconnect());

function signIn(ip: string) {
  return auth.handler(
    new Request("http://localhost:3000/api/auth/sign-in/email", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip, origin: "http://localhost:3000" },
      body: JSON.stringify({ email: "nobody@example.test", password: "wrong-password" }),
    }),
  );
}

describe("sign-in rate limit", () => {
  it("blocks the 6th attempt within a minute from the same address", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) statuses.push((await signIn("198.51.100.7")).status);
    expect(statuses.slice(0, 5).every((s) => s === 401)).toBe(true);
    expect(statuses[5]).toBe(429);
    // Stored in the database, so it holds across server instances.
    expect(await db.rateLimit.count()).toBeGreaterThan(0);
    // Another address is not affected.
    expect((await signIn("198.51.100.8")).status).toBe(401);
  });
});
