# Environment variables

Validated at startup by `src/lib/env.ts`. Real values live in the hosting
provider's secret store, never in the repository. `.env.example` lists the
local defaults.

| Variable | Needed from | Purpose |
|---|---|---|
| `DATABASE_URL` | Stage 2 | PostgreSQL connection for the app and migrations |
| `TEST_DATABASE_URL` | Stage 2 (tests only) | Throwaway database for `npm run test:db`; name must contain "test" |

Planned for later stages (added to `env.ts` when the feature lands):

| Variable | Stage | Purpose |
|---|---|---|
| `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` | 4 | Session signing and base URL |
| `STORAGE_*` (endpoint, bucket, keys) | 6 | Private object storage for PDFs, images, slips |
| `VIDEO_*` | 6 | Video host API key and playback signing key |
| `PAYHERE_MERCHANT_ID`, `PAYHERE_MERCHANT_SECRET`, `PAYHERE_SANDBOX` | 11 | PayHere checkout and notification verification |
| `ZOOM_ACCOUNT_ID`, `ZOOM_CLIENT_ID`, `ZOOM_CLIENT_SECRET`, `ZOOM_WEBHOOK_SECRET` | 11 | Zoom Server-to-Server OAuth and webhooks |
| `EMAIL_*` | 4 | Transactional email |
| `SENTRY_DSN` | 12 | Error monitoring |
