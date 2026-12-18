# SMA by Shenal: Smart Maths Academy LMS

A mathematics learning management system for Sri Lankan school students,
with a public website and portals for students, teachers, academy admins and
parents.

**Status:** Stage 2 of 12 (database and architecture). There is no user-facing
feature yet; the home page is the Next.js starter until Stage 3.

## Stack

Next.js 16 (App Router) · TypeScript · PostgreSQL · Prisma 7 · Tailwind CSS 4 ·
Vitest. Planned: Better Auth, KaTeX/MathLive, PayHere, Zoom API.

## Documentation

- [Architecture](docs/architecture.md)
- [Database design](docs/database.md)
- [Roles and permissions](docs/permissions.md)
- [Environment variables](docs/environment.md)
- [Local development](docs/development.md)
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
2. Database and system design ← current
3. Design system
4. Authentication and roles
5. Public website
6. Student portal
7. Teacher portal
8. Admin portal
9. Parent portal
10. Mathematics assessment engine
11. Payments and live classes
12. Analytics, testing, security and deployment
