# 0002. PostgreSQL with Prisma 7

**Context.** The data is strongly relational (grades, courses, enrolments,
attempts, payments) and needs transactions and integrity rules.

**Decision.** PostgreSQL 16+, Prisma ORM 7.10 (latest stable; 8.0 is still a
release candidate) with the `pg` driver adapter and the new `prisma-client`
generator. Hand-written SQL in migrations for CHECK constraints and the
append-only audit trigger.

**Consequences.** Typed queries and reviewed SQL migrations. Hosting can be any
managed Postgres (Neon, Supabase, RDS); nothing provider-specific is used.
