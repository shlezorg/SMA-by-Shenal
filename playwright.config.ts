import { defineConfig } from "@playwright/test";

/**
 * End-to-end tests against a production build on port 3200, using the test
 * database. Run with: npm run test:e2e (needs TEST_DATABASE_URL).
 */
const port = 3200;
const s3Port = 3299;
const testDb = process.env.TEST_DATABASE_URL;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${port}`,
    ...(process.env.PLAYWRIGHT_CHROME_PATH ? { launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROME_PATH } } : {}),
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1280, height: 900 } } },
    { name: "mobile", use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
  ],
  webServer: [
    {
      // In-memory S3 stand-in so lesson uploads can be tested without real R2 keys.
      command: `node tests/e2e/fake-s3.mjs`,
      port: s3Port,
      reuseExistingServer: false,
      env: { FAKE_S3_PORT: String(s3Port) },
    },
    {
      command: `npx next start -p ${port}`,
      port,
      reuseExistingServer: false,
      env: {
        DATABASE_URL: testDb ?? "",
        BETTER_AUTH_URL: `http://localhost:${port}`,
        BETTER_AUTH_SECRET: "e2e-only-secret-e2e-only-secret-1234",
        R2_ENDPOINT: `http://localhost:${s3Port}`,
        R2_BUCKET: "sma-e2e",
        R2_ACCESS_KEY_ID: "e2e",
        R2_SECRET_ACCESS_KEY: "e2e",
        // PayHere sandbox credentials made up for the tests; the e2e suite signs its own notifications.
        PAYHERE_MERCHANT_ID: "1200001",
        PAYHERE_MERCHANT_SECRET: "e2e-merchant-secret-value",
        PAYHERE_SANDBOX: "true",
        ZOOM_WEBHOOK_SECRET: "e2e-zoom-webhook-secret",
      },
    },
  ],
});
