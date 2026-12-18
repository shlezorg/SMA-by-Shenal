# 0003. Better Auth with database sessions

**Decision.** Better Auth for email and password sign-in, email verification
and password reset, with sessions stored in `sessions` and sent as HTTP-only,
Secure, SameSite cookies. Session rows can be revoked (for example when an
admin suspends an account). The identity tables follow its Prisma adapter
layout. Passwords are hashed by the library (scrypt); we never store or log
plain passwords.

**Why not JWT-only sessions?** They cannot be revoked immediately, which
matters when suspending accounts of minors or staff.

**Consequences.** Implemented and tested in Stage 4, including rate limits on
sign-in, registration and reset.
