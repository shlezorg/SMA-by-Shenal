import type { PrismaClient } from "@/generated/prisma/client";

/**
 * Fixed-window rate limit stored in the `rate_limits` table (shared with
 * Better Auth), so it holds across serverless instances. Used for server
 * actions, which do not pass through Better Auth's HTTP rate limiter.
 */
export async function hitRateLimit(
  db: Pick<PrismaClient, "$queryRaw">,
  key: string,
  max: number,
  windowSec: number,
  now: number = Date.now(),
): Promise<{ allowed: boolean; retryAfterSec: number }> {
  const windowStart = now - windowSec * 1000;
  const rows = await db.$queryRaw<{ count: number; lastRequest: bigint }[]>`
    INSERT INTO "rate_limits" ("id", "key", "count", "lastRequest")
    VALUES (gen_random_uuid(), ${`action:${key}`}, 1, ${now})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "rate_limits"."lastRequest" < ${windowStart} THEN 1 ELSE "rate_limits"."count" + 1 END,
      "lastRequest" = CASE WHEN "rate_limits"."lastRequest" < ${windowStart} THEN ${now} ELSE "rate_limits"."lastRequest" END
    RETURNING "count", "lastRequest"`;
  const row = rows[0]!;
  const allowed = row.count <= max;
  const retryAfterSec = allowed ? 0 : Math.ceil((Number(row.lastRequest) + windowSec * 1000 - now) / 1000);
  return { allowed, retryAfterSec };
}
