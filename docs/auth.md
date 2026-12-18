# Authentication and accounts

## How it works

- **Better Auth** (`src/lib/auth/server.ts`) handles email + password sign-in,
  password hashing (scrypt), sessions stored in `sessions`, HTTP-only cookies
  prefixed `sma.`, and password reset tokens. Its HTTP API is served at
  `/api/auth/*`.
- **Account status and roles** live in our own tables (`users.status`,
  `user_roles`). They cannot be set through the public sign-up API
  (`input: false`), and are read fresh on every request
  (`src/lib/auth/viewer.ts`), so a suspension applies immediately.
- **Every protected page** calls `requireRole()` (through `RolePortal`) on the
  server. `src/proxy.ts` only adds a fast redirect when there is no session
  cookie; it is not the security check.

## Flows

| Flow | Where | Notes |
|---|---|---|
| Register a student | `/register` → server action | Student details, guardian name and phone, guardian consent and terms are required. Creates a `PENDING` account with the `STUDENT` role, a student code, three `consent_records` and an audit entry. Duplicate emails get the same message as other failures. |
| Approve or reject | `/admin/registrations` | Academy or super admins only. Approval sets `ACTIVE`; rejection sets `DEACTIVATED` and ends sessions. Both notify the student and write the audit log. |
| Log in / log out | `/login`, account page | Generic error for wrong email or password. Redirects to the role's portal via `/dashboard`. |
| Forgot / reset password | `/forgot-password`, `/reset-password` | One-hour, single-use link by email. Does not reveal whether an email is registered. Resetting signs out all other sessions. |

## Rate limits

| What | Limit |
|---|---|
| Sign-in | 5 per minute per IP |
| Password reset request | 3 per 10 minutes per IP |
| Password reset | 5 per 10 minutes per IP |
| Registration (server action) | 5 valid attempts per 10 minutes per IP |
| Everything else under `/api/auth` | 100 per minute per IP |

Counters are stored in `rate_limits`, so they hold across serverless instances.

## Creating the first administrator

1. Register an account through `/register` on the deployed site.
2. With the production `DATABASE_URL` in your environment, run
   `npm run user:grant -- you@example.com SUPER_ADMIN`.
   This activates the account, grants the role and writes an audit entry.

## Tests

- `tests/db/auth.test.ts`: registration, validation, duplicate email,
  rollback on failure, mass-assignment protection, sign-in, password reset.
- `tests/db/approval.test.ts`: approval rules for every role, audit and notifications.
- `tests/db/auth-rate-limit.test.ts`: the sixth sign-in attempt in a minute is refused.
- `tests/e2e/auth.spec.ts`: register → pending → admin approves → student logs
  in, on desktop and mobile, in a real browser.
