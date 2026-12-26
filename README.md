# SMA by Shenal: Smart Maths Academy LMS

A mathematics learning management system for Sri Lankan school students,
with a public website and portals for students, teachers, academy admins and
parents.

**Status:** Stage 10 of 12 (mathematics assessment engine). Teachers keep a
question bank per course (multiple choice, true/false, number and maths
expression questions) and build timed or untimed quizzes from it; students
take them and are marked on the server straight away, with equivalent algebra
accepted (2(x+3) = 2x+6). Students, teachers and linked parents see results. Admins can import
ready-made question banks for Grades 6 to 11 (English medium), written to follow the
government textbooks chapter by chapter, as draft quizzes to review and publish.
Parents register with their
child's student code and name; the academy approves each link before the
parent can follow the child's courses and progress. Administrators manage
grades, courses, teacher assignment, fee plans, user accounts and roles,
manual enrolments, and can read the audit log. Teachers build and publish
lessons with maths, videos, links and private files; students join courses,
study and track progress. The mathematics assessment engine follows in Stage 10.

## Stack

Next.js 16 (App Router) · TypeScript · PostgreSQL · Prisma 7 · Tailwind CSS 4 ·
KaTeX · mathjs · Better Auth · Vitest · Playwright. Planned: PayHere, Zoom API.

## Documentation

- [Architecture](docs/architecture.md)
- [Database design](docs/database.md)
- [Roles and permissions](docs/permissions.md)
- [Environment variables](docs/environment.md)
- [Local development](docs/development.md)
- [Design system](docs/design-system.md)
- [Authentication and accounts](docs/auth.md)
- [Public website](docs/public-website.md)
- [Student portal](docs/student-portal.md)
- [Teacher portal](docs/teacher-portal.md)
- [Admin portal](docs/admin-portal.md)
- [Parent portal](docs/parent-portal.md)
- [Quizzes and maths marking](docs/assessments.md)
- [Textbook question banks, Grades 6–11](docs/textbook-question-banks.md)
- [Online payment (PayHere) and live classes (Zoom)](docs/payments-and-live-classes.md)
- [Architecture decision records](docs/adr/README.md)

## Quick start

```bash
npm install
cp .env.example .env
npm run db:deploy && npm run db:seed
npm run dev
```

## Roadmap

1. Investigation and plan ✓
2. Database and system design ✓
3. Design system ✓
4. Authentication and roles ✓
5. Public website ✓
6. Student portal ✓
7. Teacher portal ✓
8. Admin portal ✓
9. Parent portal ✓
10. Mathematics assessment engine ← current
11. Payments and live classes
12. Analytics, testing, security and deployment
