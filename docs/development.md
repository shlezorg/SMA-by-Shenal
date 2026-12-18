# Local development

Requirements: Node.js 22+, PostgreSQL 16+.

```bash
npm install                      # also generates the Prisma client
cp .env.example .env             # adjust credentials if needed
createdb sma_dev && createdb sma_test
npm run db:deploy                # apply migrations to sma_dev
npm run db:seed                  # optional development sample data
npm run dev
```

## Checks

```bash
npm run typecheck
npm run lint
npm test                                             # unit tests
TEST_DATABASE_URL=postgresql://…/sma_test npm run test:db   # database tests
```

The database tests apply migrations to `TEST_DATABASE_URL` and empty every
table between tests, so it must be a throwaway database (the name must
contain "test").

## Changing the schema

1. Edit `prisma/schema.prisma`.
2. `npm run db:migrate -- --name short_description` (review the SQL it writes).
3. Add or update tests in `tests/db`.
4. Update `docs/database.md` if the design changed.

## Deployment (Vercel)

The app is hosted on Vercel with a managed PostgreSQL database (Neon, added
from the Vercel Storage tab, which sets `DATABASE_URL`). Vercel runs the
`vercel-build` script, which applies pending migrations with
`prisma migrate deploy` before `next build`. Every pull request gets a preview
deployment; `main` is the live site.
