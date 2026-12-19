# Admin portal (Stage 8)

For academy administrators and super administrators. Every page checks the
role on the server, and every action checks its own permission again in
`src/modules/admin/*` (see [permissions](permissions.md)).

## Pages

| Path | What it does | Permission |
|---|---|---|
| `/admin` | Counts from the database: registrations waiting, active students and teachers, course requests, new messages, published courses, active course places; warns about courses without a teacher. | — |
| `/admin/registrations` | Approve or reject student registrations (Stage 4). | `users.manage` |
| `/admin/parent-links` | Approve or reject parent link requests, with match hints against the student's guardian details (Stage 9, see [parent portal](parent-portal.md)). | `parentLinks.manage` |
| `/admin/enrolments` | Approve or reject requests to join paid courses (Stage 6). | `enrolments.manage` |
| `/admin/users` | Search by name, email or student code; filter by role and status. | `users.read` |
| `/admin/users/new` | Create a teacher (or, for super admins, an academy admin) account. | `teachers.manage` / `roles.manage` |
| `/admin/users/[id]` | Status (suspend, reactivate, close), sign out everywhere, email a password link, staff roles, student details, manual enrolments, recent changes. | various, below |
| `/admin/courses` | All courses with status, teachers and active students. | `academics.manage` |
| `/admin/courses/new`, `/admin/courses/[id]` | Create and edit courses; publish, move to draft, archive, delete an empty draft; assign lead and assistant teachers. | `academics.manage`, `teachers.manage` |
| `/teacher` ("Course content") | Lesson editing, shared with teachers (Stage 7). | `content.manage` |
| `/admin/grades` | Add grades, rename them, hide or show them. | `academics.manage` |
| `/admin/fees` | Fee plans shown on the public Fees page. | `pricing.manage` |
| `/admin/audit` | Read-only audit log, filterable by action. | `audit.read` |

## Rules worth knowing

- **Nobody changes their own status or roles.** Another administrator has to.
- **Admin accounts** (academy or super admin) can only be changed by a super
  admin. The last active super admin can't be suspended, closed or demoted.
- **Roles from this portal:** Teacher (`teachers.manage`), Academy admin and
  Super admin (`roles.manage`, super admins only). Students and parents
  register themselves. Removing the Teacher role also removes the person from
  all courses. An account always keeps at least one role.
- **Suspending or closing** an account deletes its sessions, so the person is
  signed out at once, and sends them a notification. Records are kept;
  reactivating restores access.
- **Staff accounts** are created without a password. The person receives a
  one-hour email link to choose their own; the admin never sees or sets it.
  If email (Resend) isn't configured, the account is still created and the
  page says the email could not be sent. Use “Email a password link” once
  email works.
- **Courses** start as drafts. Publishing makes the course and its active fee
  plans public and lets students join. Archiving hides it; only an empty
  draft can be deleted.
- **Fee plans** are entered in rupees and stored in cents. Once a plan has a
  payment or subscription, its price and billing period are locked: create a
  new plan and deactivate the old one.
- **Manual enrolment** is for fees paid at the academy until online payment
  (Stage 11). An optional end date gives access until the end of that day
  (Sri Lanka time). Pausing, restoring and cancelling notify the student;
  progress is kept.
- Every change above is written to the audit log.

## Tests

- `tests/db/admin.test.ts`: permission boundaries, self-protection, last
  super admin, course publishing and deletion rules, teacher assignment, fee
  plan locking, user search, student details, manual enrolments, audit log.
- `tests/unit/admin.test.ts`: rupee parsing, course web addresses, which roles
  each admin can grant, email-failure detection.
- `tests/e2e/admin.spec.ts`: an admin creates a teacher, creates, staffs,
  prices and publishes a course (checked on the public pages), enrols a
  student and suspends them (they are signed out); students can't open admin
  pages.
