# Environment variables

Validated at startup by `src/lib/env.ts`. Real values live in the hosting
provider's secret store, never in the repository. `.env.example` lists the
local defaults.

| Variable | Needed from | Purpose |
|---|---|---|
| `DATABASE_URL` | Stage 2 | PostgreSQL connection for the app and migrations |
| `TEST_DATABASE_URL` | Stage 2 (tests only) | Throwaway database for `npm run test:db` and `npm run test:e2e`; name must contain "test" |
| `BETTER_AUTH_SECRET` | Stage 4 | **Required in production.** At least 32 random characters; signs session cookies and tokens. Changing it signs everyone out. |
| `BETTER_AUTH_URL` | Stage 4 | Public base URL used in emailed links. Optional on Vercel: falls back to the production or deployment URL. |
| `RESEND_API_KEY`, `EMAIL_FROM` | Stage 4 | Transactional email (password reset). Without them, email is only logged in development; in production, sending fails with a clear error. |

Planned for later stages (added to `env.ts` when the feature lands):

| Variable | Stage | Purpose |
|---|---|---|
| `STORAGE_*` (endpoint, bucket, keys) | 6 | Private object storage for PDFs, images, slips |
| `VIDEO_*` | 6 | Video host API key and playback signing key |
| `PAYHERE_MERCHANT_ID`, `PAYHERE_MERCHANT_SECRET`, `PAYHERE_SANDBOX` | 11 | PayHere checkout and notification verification |
| `ZOOM_ACCOUNT_ID`, `ZOOM_CLIENT_ID`, `ZOOM_CLIENT_SECRET`, `ZOOM_WEBHOOK_SECRET` | 11 | Zoom Server-to-Server OAuth and webhooks |
| `SENTRY_DSN` | 12 | Error monitoring |
