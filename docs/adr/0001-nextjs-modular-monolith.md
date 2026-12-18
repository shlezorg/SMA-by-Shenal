# 0001. Next.js + TypeScript modular monolith

**Context.** The repository was empty; the academy runs a WordPress site with
custom PHP pages. We need a public website (SEO, fast on mobile data) and four
authenticated portals sharing one backend.

**Decision.** One Next.js (App Router) application in TypeScript. Server
components and server actions keep data access on the server. Domain logic is
grouped by module under `src/modules`.

**Why not keep WordPress?** Role-scoped portals, an exam engine with
server-side marking, and verified payments would all be custom plugin code
with weaker typing and testing. Content can still be migrated from it.

**Why not separate frontend and API services?** At this size, two deployables
double the work (auth across services, versioning, CORS) without a benefit.
Route handlers give a REST surface when mobile apps or integrations need one.

**Consequences.** Next.js 16 changes quickly; follow `node_modules/next/dist/docs`.
