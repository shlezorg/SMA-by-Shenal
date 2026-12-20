# Environment variables

Validated at startup by `src/lib/env.ts`. Real values live in the hosting
provider's secret store, never in the repository. `.env.example` lists the
local defaults.

| Variable | Needed from | Purpose |
|---|---|---|
| `DATABASE_URL` | Stage 2 | PostgreSQL connection for the app and migrations |
| `TEST_DATABASE_URL` | Stage 2 (tests only) | Throwaway database for `npm run test:db` and `npm run test:e2e`; name must contain "test" |
| `BETTER_AUTH_SECRET` | Stage 4 | **Required in production.** At least 32 random characters; signs session cookies and tokens. Changing it signs everyone out. Without it, public pages still load but logging in, registering and every portal fail with an error that names this variable. |
| `BETTER_AUTH_URL` | Stage 4 | Public base URL used in emailed links. Optional on Vercel: falls back to the production or deployment URL. |
| `RESEND_API_KEY`, `EMAIL_FROM` | Stage 4 | Transactional email: password reset, set-password links for new staff, and registration emails (registration received, approved or rejected, parent link decided; sent to the student and the guardian email they gave). Without them, email is only logged in development. In production, password links fail with a clear error, and registration emails are skipped with a log line so sign-up still works. EMAIL_FROM must use a domain verified in Resend, e.g. `SMA by Shenal <no-reply@yourdomain>`. |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | Stage 7 | Cloudflare R2 bucket for lesson PDFs and images. All four or none: without them, uploads and file downloads are switched off and the pages say so. Setup steps in [teacher-portal.md](teacher-portal.md#cloudflare-r2-setup). |
| `R2_ENDPOINT` | Stage 7 (tests only) | Overrides the R2 endpoint; the e2e tests point it at an in-memory S3 stand-in. Don't set it in production. |

Planned for later stages (added to `env.ts` when the feature lands):

| Variable | Stage | Purpose |
|---|---|---|
| `PAYHERE_MERCHANT_ID`, `PAYHERE_MERCHANT_SECRET`, `PAYHERE_SANDBOX` | 11 | PayHere checkout and notification verification |
| `ZOOM_ACCOUNT_ID`, `ZOOM_CLIENT_ID`, `ZOOM_CLIENT_SECRET`, `ZOOM_WEBHOOK_SECRET` | 11 | Zoom Server-to-Server OAuth and webhooks |
| `SENTRY_DSN` | 12 | Error monitoring |
