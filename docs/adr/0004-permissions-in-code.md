# 0004. Permissions defined in code, scoped by data

**Decision.** The role→capability matrix lives in `src/lib/auth/permissions.ts`.
Which records a capability applies to is decided by database relationships in
`src/lib/auth/scope.ts` (course assignments, active enrolments, active parent
links). Roles are stored per user in `user_roles`.

**Why not editable permissions in the database?** A small academy gains
little from a permission editor, and it makes it easy to grant too much by
mistake. In code, every change is reviewed and tested. Admins still assign
*roles* and *course assignments* from the admin portal.

**Consequences.** Adding a permission needs a code change and a test. If
finer-grained custom roles are ever required, the matrix can move into a
table without changing call sites.
