# Roles and permissions

Defined in `src/lib/auth/permissions.ts` (capabilities) and
`src/lib/auth/scope.ts` (record-level rules). Both run on the server.

## Roles

| Role | Who |
|---|---|
| `SUPER_ADMIN` | Platform owner. Everything, including system settings and role grants. |
| `ACADEMY_ADMIN` | Office staff. People, academics, pricing, payments, but not system settings or role grants. |
| `TEACHER` | Teaching staff. Content, assessments and classes for **assigned courses only**. |
| `STUDENT` | Learner. Own learning and records. |
| `PARENT` | Guardian. Records and payments of **actively linked children only**. |

A user can hold more than one role (for example a teacher who is also a parent).
Users whose status is not `ACTIVE` have no permissions at all.

## Capability matrix

| Permission | Super | Admin | Teacher | Student | Parent |
|---|:-:|:-:|:-:|:-:|:-:|
| system.settings.manage, roles.manage | ✓ | | | | |
| audit.read | ✓ | ✓ | | | |
| users.read, users.manage, teachers.manage, parentLinks.manage | ✓ | ✓ | | | |
| academics.manage, pricing.manage, enrolments.manage | ✓ | ✓ | | | |
| content.manage, questionBank.manage, assessments.manage | ✓ | ✓ | own courses | | |
| assignments.mark, liveClasses.manage, announcements.publish | ✓ | ✓ | own courses | | |
| enquiries.manage (contact-form messages) | ✓ | ✓ | | | |
| payments.read | ✓ | ✓ | | | linked children |
| payments.verify, refunds.decide | ✓ | ✓ | | | |
| learn.access | ✓ | | | ✓ | |
| studentRecords.read | ✓ | ✓ | enrolled in own courses | self | linked children |
| analytics.academy | ✓ | ✓ | | | |
| analytics.course | ✓ | ✓ | own courses | | |

## Scope rules (tested in `tests/db/scope.test.ts`)

- **canManageCourse**: admins, or a teacher listed in `course_teachers`.
- **canReadStudent**: the student; admins; a parent with an `ACTIVE`
  `parent_student_links` row; a teacher of a course the student is actively
  enrolled in (enrolment `ACTIVE`, started, not past `endsAt`).
- **canViewLesson**: course staff always; otherwise lesson and course must be
  `PUBLISHED`, and the student needs an active enrolment, unless the lesson is
  a free preview.
- **canJoinLiveClass**: course staff; or an actively enrolled student from 15
  minutes before start until the end. Cancelled and completed classes never
  release the link.
- **canSeeAttemptAnswers**: never while in progress; after submission per the
  assessment's `answerRelease` rule; course staff always.

## How handlers use it

```ts
const viewer = await getViewer();                 // from the session (Stage 4)
requirePermission(viewer, "studentRecords.read"); // capability
if (!(await canReadStudent(db, viewer, studentId))) throw new ForbiddenError();
```

Every permission-sensitive admin action also writes an `audit_logs` row.
