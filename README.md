# SMA by Shenal: Smart Maths Academy LMS

A mathematics learning management system for Sri Lankan school students,
with a public website and portals for students, teachers, academy admins and
parents.

**Status:** Stage 6 of 12 (student portal). Students join free courses or
request paid ones (approved by an admin), study lessons with maths, videos and
links, track progress and bookmarks, and get notifications. The public site
reads live data, and contact messages go to an admin inbox. The teacher portal
follows in Stage 7.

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
4. Authentication and roles ← current
5. Public website
6. Student portal
7. Teacher portal
8. Admin portal
9. Parent portal
10. Mathematics assessment engine
11. Payments and live classes
12. Analytics, testing, security and deployment
