# Database design

PostgreSQL, managed with Prisma Migrate. Source of truth:
[`prisma/schema.prisma`](../prisma/schema.prisma). The first migration is
[`prisma/migrations/20261218120953_init`](../prisma/migrations/20261218120953_init/migration.sql).

## Conventions

- UUIDv7 primary keys (time-ordered, safe to expose, no enumeration).
- Tables are `snake_case`; columns keep Prisma's camelCase names.
- Money is integer minor units (`amountMinor`, e.g. `100000` = LKR 1,000.00) plus a currency code.
- All timestamps are UTC. Display converts to Asia/Colombo.
- Deletion rules are explicit on every relation: personal learning data
  cascades with the user; financial and academic records `Restrict` so they
  cannot vanish by accident.

## Areas (44 tables)

| Area | Tables |
|---|---|
| Identity | `users`, `sessions`, `accounts`, `verifications`, `user_roles` |
| Profiles and consent | `student_profiles`, `parent_profiles`, `teacher_profiles`, `parent_student_links`, `consent_records` |
| Files | `files` |
| Academic structure | `grades`, `courses`, `course_teachers`, `subjects`, `topics`, `lessons`, `lesson_resources` |
| Learning | `enrolments`, `lesson_progress`, `bookmarks` |
| Assessment | `questions`, `question_options`, `assessments`, `assessment_questions`, `attempts`, `attempt_questions`, `attempt_answers` |
| Assignments | `assignments`, `submissions` |
| Live classes | `live_classes`, `attendance` |
| Billing | `plans`, `subscriptions`, `payments`, `payment_events`, `refunds` |
| Communication | `announcements`, `notifications` |
| Operations | `activity_events`, `audit_logs`, `settings`, `rate_limits` |
| Public website | `enquiries` (contact-form messages; no IP address stored) |

## Core relationships

```mermaid
erDiagram
  users ||--o{ user_roles : has
  users ||--o| student_profiles : "is student"
  users ||--o{ parent_student_links : "parent of"
  grades ||--o{ courses : offers
  courses ||--o{ subjects : contains
  subjects ||--o{ topics : contains
  topics ||--o{ lessons : contains
  lessons ||--o{ lesson_resources : has
  courses ||--o{ course_teachers : "taught by"
  users ||--o{ enrolments : enrols
  courses ||--o{ enrolments : has
  topics ||--o{ questions : tags
  questions ||--o{ question_options : has
  courses ||--o{ assessments : has
  assessments ||--o{ assessment_questions : uses
  assessments ||--o{ attempts : "sat as"
  attempts ||--o{ attempt_questions : served
  attempts ||--o{ attempt_answers : answered
  courses ||--o{ live_classes : schedules
  live_classes ||--o{ attendance : records
  plans ||--o{ subscriptions : sold
  subscriptions ||--o{ payments : billed
  payments ||--o{ payment_events : notified
  payments ||--o{ refunds : refunded
```

## Design notes

**Grade → Course → Subject → Topic → Lesson.** A *course* is one grade and
medium offering (e.g. Grade 8, Sinhala medium). Since the academy teaches
only mathematics, a *subject* is a maths strand inside the course (Number,
Algebra, Geometry, Statistics). This keeps the requested five-level hierarchy
meaningful.

**One assessment model.** Quizzes, exams and mock exams share `assessments`
(`type` distinguishes them) because they need the same engine: timing,
randomisation, attempts, marking and answer release. Free topic practice uses
`attempts` with `mode = PRACTICE` and no assessment (enforced by a CHECK).

**Results live on the attempt.** `attempts.score/maxScore/percent` is the
result; per-question marks are in `attempt_answers`. A separate results table
would duplicate data.

**Attempt snapshots.** `attempt_questions` records exactly which questions,
order, option order and random parameters a student saw. Marking and review
use the snapshot, so editing a question later never changes a past result.

**Answers stay on the server.** `questions.answerSpec`, `question_options.isCorrect`
and explanations are never serialised to a student before submission
(`canSeeAttemptAnswers`).

**Maths answers.** `answerSpec` holds the marking rule: a numeric value with
tolerance and optional unit, or an expected expression checked for algebraic
equivalence. `params` defines randomised variables for generated variants.

**Payments.** A `payments` row is created `PENDING` with our `orderId` before
the student is sent to PayHere. Gateway notifications are first written to
`payment_events` (unique `dedupeKey`, so retries are harmless), the signature
is verified, then the payment, subscription and enrolment are updated in one
transaction. `(gateway, gatewayPaymentId)` is unique to stop replays.
Bank-transfer slips are uploaded to `files` and verified by an admin.

**Consent.** `consent_records` stores who agreed to which policy version and
when, including guardian consent for minors.

**Audit log.** `audit_logs` is append-only, enforced by a database trigger.
The only permitted update is clearing `actorId` when that user is deleted.

## Integrity rules in SQL

Prisma cannot express CHECK constraints, so the init migration adds them by
hand: grade level range, percent ranges, positive marks and amounts, assessment
window order, live class end after start, subscription period order, no
self-linked parent, and practice/assessment attempt shape. All are covered by
`tests/db/constraints.test.ts`. Later migrations add their own checks, such as
the `enquiries` name and message lengths and "handled" consistency
(`tests/db/public-site.test.ts`).

## Migration strategy

- Development: `npm run db:migrate` creates and applies a migration.
- Production: `npm run db:deploy` (`prisma migrate deploy`) runs in the
  release step before the new version takes traffic. Never `migrate dev` or
  `db push` against production.
- Migrations are additive where possible (add column, backfill, then make
  required) so a deploy never breaks the running version.
- Take a database backup before every production migration.
