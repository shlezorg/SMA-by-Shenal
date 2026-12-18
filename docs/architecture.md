# Architecture

SMA (Smart Maths Academy) is one Next.js application that serves the public
website and four role portals from a single backend and PostgreSQL database.

```mermaid
flowchart LR
  subgraph Browser
    P[Public site]
    S[Student portal]
    T[Teacher portal]
    A[Admin portal]
    G[Parent portal]
  end
  subgraph "Next.js app (server)"
    RH[Server actions and route handlers]
    AZ[Permission layer<br/>capabilities + scope]
    MOD[Modules: academics, assessment,<br/>live, billing, notifications, analytics]
  end
  DB[(PostgreSQL)]
  OBJ[(Object storage<br/>PDFs, images, slips)]
  VID[Video host<br/>signed playback]
  PH[PayHere]
  ZM[Zoom API]
  EM[Email provider]

  P & S & T & A & G --> RH --> AZ --> MOD --> DB
  MOD --> OBJ
  MOD --> VID
  MOD --> ZM
  MOD --> EM
  PH -- "server-to-server notify (md5sig verified)" --> RH
```

## Principles

1. **Server is the authority.** Every read and write goes through a server
   action or route handler that checks a capability and, for a specific
   record, a scope rule (`src/lib/auth`). UI visibility is cosmetic.
2. **No invented data.** Production dashboards read only real rows. The seed
   script is development-only and labels everything `[DEV SAMPLE]`.
3. **Minors' privacy by design.** Minimal student fields, guardian consent
   records, no public student pages, files private by default.
4. **Money is verified, not trusted.** Paid access follows a verified gateway
   notification or an admin-verified bank slip, never a browser redirect.
5. **Modular monolith.** One deployable app with clear module folders. Split
   only if load or team size ever demands it.

## Code layout (target)

```
prisma/                 schema, migrations, dev seed
src/app/                routes: (public), student/, teacher/, admin/, parent/, api/
src/lib/auth/           permissions (capabilities) and scope (record checks)
src/lib/db.ts           Prisma client (pg driver adapter)
src/lib/env.ts          validated environment
src/modules/<name>/     server logic per domain (added stage by stage)
src/components/         design system (Stage 3)
tests/unit, tests/db    Vitest; tests/e2e Playwright (later stages)
docs/                   architecture, database, permissions, ADRs
```

## Decisions

See [`docs/adr`](./adr) for the reasoning behind each major choice.
