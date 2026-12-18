# SMA by Shenal: Smart Maths Academy LMS

A mathematics learning management system for Sri Lankan school students,
with a public website and portals for students, teachers, academy admins and
parents.

**Status:** Stage 7 of 12 (teacher portal). Teachers build their courses'
subjects, topics and lessons, write notes with live maths preview, add
YouTube/Vimeo videos, links and private PDF/image files (Cloudflare R2), publish
lessons and follow their students' progress. Students join free courses or
request paid ones (approved by an admin) and study lessons with progress and
bookmarks. The admin tools for courses and users follow in Stage 8.

## Stack

Next.js 16 (App Router) · TypeScript · PostgreSQL · Prisma 7 · Tailwind CSS 4 ·
KaTeX · Better Auth · Vitest · Playwright. Planned: MathLive, PayHere, Zoom API.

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
7. Teacher portal ← current
8. Admin portal
9. Parent portal
10. Mathematics assessment engine
11. Payments and live classes
12. Analytics, testing, security and deployment
