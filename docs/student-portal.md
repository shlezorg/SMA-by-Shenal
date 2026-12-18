# Student portal (Stage 6)

All pages are under `/student` and use `RolePortal` (STUDENT role, ACTIVE
status). Every read and write goes through `src/modules/learning/*`, which
checks `learn.access` and, for lessons, `canViewLesson` on the server.

| Path | What it does |
|---|---|
| `/student` | Continue learning, enrolled courses with progress, pending requests, unread count |
| `/student/courses` | Enrolled courses and courses to join (own grade and medium by default, `?all=1` for every grade) |
| `/student/courses/[slug]` | Join/request button, progress, lesson outline (locked lessons are not links) |
| `/student/lessons/[id]` | Notes (Markdown + LaTeX), video embeds, links, bookmark, mark complete, previous/next |
| `/student/bookmarks` | Bookmarked lessons the student can still open |
| `/student/notifications` | Own notifications; mark one or all read |
| `/student/profile` | Read-only profile and guardian details |
| `/admin/enrolments` | Admin queue for paid-course requests (approve/reject; audited, notifies the student) |

## Enrolment rules

- **Free course** (`courses.isFree`): joining creates an ACTIVE enrolment
  (`source = FREE_COURSE`) at once.
- **Paid course**: joining creates a PENDING request (`source = MANUAL`). An
  admin with `enrolments.manage` approves it once the fee is arranged. Online
  payment (PayHere) replaces this step in Stage 11.
- Rejected or expired enrolments can be requested again; suspended ones
  cannot (the student is told to contact the academy).
- Pending accounts, parents and teachers cannot enrol (`learn.access`).

## Lesson content

- `lessons.description` is Markdown with `$…$` and `$$…$$` maths, rendered by
  `RichText` (`react-markdown` + `remark-math`, KaTeX on the server). Raw HTML,
  images and non-http links are never rendered.
- Video resources: YouTube (privacy-enhanced `youtube-nocookie.com`) and Vimeo
  embeds from strictly validated IDs. Bunny Stream and uploaded files need
  signed URLs from a storage provider, which is not configured yet, so those
  resources are not shown. PDF/document resources wait for the same reason.
- Progress: opening a lesson sets IN_PROGRESS and logs `LESSON_VIEWED`;
  "Mark complete" sets COMPLETED and logs `LESSON_COMPLETED`. Course progress
  counts published lessons only.
