# Parent portal (Stage 9)

Parents and guardians follow their children's courses and progress. Students
are usually minors, so a parent account sees nothing about a child until the
academy has approved the link.

## How a parent gets linked

1. The child registers first (`/register`) and is given a **student code**,
   shown on their account page (e.g. `SMA-26-AB12C`).
2. The parent registers at `/register/parent` with their own name, phone,
   email and password, plus the child's **student code and name** (the full
   registered name or the first name) and how they are related.
   - Code and name must both match an existing, non-closed student. A wrong
     code or name gives the same message and creates nothing, so a guessed
     code reveals nothing. Each real attempt counts towards a limit of 5 per
     10 minutes per connection.
   - The account is created as `PENDING`, with a `PENDING` link, TERMS and
     PRIVACY consent records and an audit entry.
3. An administrator reviews the request at `/admin/parent-links`. The page
   shows the parent's details next to the guardian details the student gave
   at registration, with **Name / Phone / Email match** hints. The academy may
   phone the parent before deciding.
   - **Approve:** the link becomes `ACTIVE`; a pending parent account is
     activated; the parent is notified.
   - **Reject:** the link becomes `REVOKED`; a pending parent with no other
     request is closed and signed out; the parent is notified.
4. A signed-in parent can ask to link another child at `/parent/link`
   (same checks, also rate limited). It goes through the same review.
5. Administrators can end an approved link from the parent's or the
   student's page in `/admin/users`. Access stops immediately.

Nobody can approve a link to their own account.

## What a parent sees

| Path | Contents |
|---|---|
| `/parent` | Each linked child: grade, student code, number of active courses, last study date. Requests still waiting are listed separately. |
| `/parent/children/[id]` | Lessons completed in active courses, lessons completed in the last 14 days, each course with progress and access status, and the last 14 days of study. |
| `/parent/link` | Ask to link another child. |
| `/parent/notifications` | Decisions on link requests and other account messages. |

Access goes through `canReadStudent` (see [permissions](permissions.md)): a
child page returns "not found" for any student without an `ACTIVE` link, so
a missing link and a missing student look the same. Parents never see other
students, passwords, sessions, or the child's contact details.

Results, attendance and payments will appear here when those features are
built (Stages 10 and 11).

## What the student sees

`/student/profile` lists the parent accounts that can see the student's
progress, so the student knows who has access.

## Code

- `src/modules/accounts/parents.ts`: registration, link requests, review,
  revoke, the parent's views.
- `src/modules/accounts/relationships.ts`: relationship labels (browser-safe).
- `src/app/(auth)/register/parent/`, `src/app/parent/`,
  `src/app/admin/parent-links/`.
- Tests: `tests/db/parents.test.ts`, `tests/unit/parents.test.ts`,
  `tests/e2e/parent.spec.ts`.

No database migration was needed: `parent_profiles` and
`parent_student_links` were part of the Stage 2 schema.
