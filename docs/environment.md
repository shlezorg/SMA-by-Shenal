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
| `SMTP_USER`, `SMTP_PASSWORD` | Stage 9 | Email through an SMTP account, normally Gmail: the full Gmail address and a Gmail **app password** (see [Sending email from Gmail](#sending-email-from-gmail)). Used when `RESEND_API_KEY` isn't set. |
| `SMTP_HOST`, `SMTP_PORT` | Stage 9 | Optional. Default `smtp.gmail.com` and `465` (TLS). |
| `RESEND_API_KEY`, `EMAIL_FROM` | Stage 4 | Email through Resend; needs a domain verified in Resend. `EMAIL_FROM` e.g. `SMA by Shenal <no-reply@yourdomain>`; with SMTP it is optional (defaults to `SMA by Shenal <SMTP_USER>`). Resend wins when both are set. |

**What is emailed:** password reset, set-password links for new staff, and registration emails (registration received, approved or rejected, parent link decided; sent to the student and the guardian email they gave). With no email set up, email is only logged in development. In production, password links fail with a clear error, and registration emails are skipped with a log line so sign-up still works.
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | Stage 7 | Cloudflare R2 bucket for lesson PDFs and images. All four or none: without them, uploads and file downloads are switched off and the pages say so. Setup steps in [teacher-portal.md](teacher-portal.md#cloudflare-r2-setup). |
| `R2_ENDPOINT` | Stage 7 (tests only) | Overrides the R2 endpoint; the e2e tests point it at an in-memory S3 stand-in. Don't set it in production. |

| Variable | Stage | Purpose |
|---|---|---|
| `PAYHERE_MERCHANT_ID`, `PAYHERE_MERCHANT_SECRET` | 11 | PayHere online payment. Both or none; without them students use the manual request flow. See [payments-and-live-classes.md](payments-and-live-classes.md). |
| `PAYHERE_SANDBOX` | 11 | `true` (default) uses the PayHere sandbox; `false` takes real money. |
| `ZOOM_ACCOUNT_ID`, `ZOOM_CLIENT_ID`, `ZOOM_CLIENT_SECRET` | 11 | Zoom Server-to-Server OAuth, to create meetings. All three or none; without them teachers paste a meeting link. |
| `ZOOM_WEBHOOK_SECRET` | 11 | Verifies Zoom's meeting started/ended events at `/api/zoom/webhook`. |

Planned for later stages (added to `env.ts` when the feature lands):

| Variable | Stage | Purpose |
|---|---|---|
| `SENTRY_DSN` | 12 | Error monitoring |

## Sending email from Gmail

Until the academy has its own domain, the site can send email from a Gmail
account (Google allows roughly 500 emails a day from a normal account).

1. Use a Gmail account for the academy. Turn on **2-Step Verification**
   (Google Account > Security).
2. Open https://myaccount.google.com/apppasswords, create an app password
   named "SMA website", and copy the 16-character password.
3. In Vercel > Settings > Environment Variables, add for Production and
   Preview: `SMTP_USER` = the Gmail address, `SMTP_PASSWORD` = the app password.
4. Redeploy, then test with "Forgot password" on the login page.

Emails show as from "SMA by Shenal" with the Gmail address. To switch to
Resend later, add `RESEND_API_KEY` and `EMAIL_FROM`; Resend is used whenever
it is set.

## AI question writing (optional)

`ANTHROPIC_API_KEY` switches on "Write draft questions with AI" in the teacher
question bank. `AI_MODEL` and `AI_DAILY_QUESTION_LIMIT` are optional. See
[ai-generation.md](ai-generation.md).
