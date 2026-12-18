import { execSync } from "node:child_process";

/**
 * Applies pending migrations to the test database before the DB test suite.
 * TEST_DATABASE_URL must point at a throwaway database: tests delete rows.
 */
export default function setup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("TEST_DATABASE_URL is not set. See docs/development.md.");
  if (!/test/i.test(new URL(url).pathname)) {
    throw new Error("Refusing to run: TEST_DATABASE_URL database name must contain 'test'.");
  }
  execSync("npx prisma migrate deploy", {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: url },
  });
}
