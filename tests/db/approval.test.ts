import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { ForbiddenError } from "@/lib/auth/permissions";
import { approveRegistration, listPendingRegistrations, rejectRegistration } from "@/modules/accounts/approval";
import { hitRateLimit } from "@/lib/rate-limit";
import { makeUser, resetDb, testDb, uniq } from "./helpers";

const db = testDb();
beforeEach(() => resetDb(db));
afterAll(() => db.$disconnect());

async function pendingStudent() {
  return makeUser(db, ["STUDENT"], "PENDING");
}

describe("registration approval", () => {
  it("lets an academy admin approve: account becomes ACTIVE, with notification and audit entry", async () => {
    const admin = await makeUser(db, ["ACADEMY_ADMIN"]);
    const s = await pendingStudent();
    expect((await listPendingRegistrations(db, admin)).map((u) => u.id)).toEqual([s.id]);

    const res = await approveRegistration(db, admin, s.id);
    expect(res).toEqual({ changed: true, status: "ACTIVE" });
    expect((await db.user.findUniqueOrThrow({ where: { id: s.id } })).status).toBe("ACTIVE");
    expect(await db.notification.count({ where: { userId: s.id, type: "ACCOUNT" } })).toBe(1);
    const log = await db.auditLog.findFirstOrThrow({ where: { action: "user.approve", entityId: s.id } });
    expect(log.actorId).toBe(admin.id);
    expect(await listPendingRegistrations(db, admin)).toEqual([]);
  });

  it("rejecting deactivates the account and ends its sessions", async () => {
    const admin = await makeUser(db, ["SUPER_ADMIN"]);
    const s = await pendingStudent();
    await db.session.create({ data: { userId: s.id, token: uniq("t"), expiresAt: new Date(Date.now() + 1e7) } });
    await rejectRegistration(db, admin, s.id);
    expect((await db.user.findUniqueOrThrow({ where: { id: s.id } })).status).toBe("DEACTIVATED");
    expect(await db.session.count({ where: { userId: s.id } })).toBe(0);
  });

  it("does nothing to an account that was already decided", async () => {
    const admin = await makeUser(db, ["ACADEMY_ADMIN"]);
    const s = await makeUser(db, ["STUDENT"], "SUSPENDED");
    expect(await approveRegistration(db, admin, s.id)).toEqual({ changed: false, status: "SUSPENDED" });
    expect(await db.auditLog.count()).toBe(0);
  });

  it.each([["TEACHER"], ["STUDENT"], ["PARENT"]] as const)("refuses a %s", async (role) => {
    const actor = await makeUser(db, [role]);
    const s = await pendingStudent();
    await expect(approveRegistration(db, actor, s.id)).rejects.toThrow(ForbiddenError);
    await expect(listPendingRegistrations(db, actor)).rejects.toThrow(ForbiddenError);
    expect((await db.user.findUniqueOrThrow({ where: { id: s.id } })).status).toBe("PENDING");
  });

  it("refuses a suspended admin and anonymous callers", async () => {
    const suspended = await makeUser(db, ["ACADEMY_ADMIN"], "SUSPENDED");
    const s = await pendingStudent();
    await expect(approveRegistration(db, suspended, s.id)).rejects.toThrow(ForbiddenError);
    await expect(approveRegistration(db, null, s.id)).rejects.toThrow(ForbiddenError);
  });

  it("does not let an admin approve their own account", async () => {
    const admin = await makeUser(db, ["ACADEMY_ADMIN"]);
    await expect(approveRegistration(db, admin, admin.id)).rejects.toThrow(ForbiddenError);
  });
});

describe("server action rate limit", () => {
  it("allows up to the limit per window, then blocks until the window passes", async () => {
    const t0 = 1_800_000_000_000;
    for (let i = 0; i < 3; i++) expect((await hitRateLimit(db, "k", 3, 60, t0 + i)).allowed).toBe(true);
    const blocked = await hitRateLimit(db, "k", 3, 60, t0 + 10);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBe(60);
    expect((await hitRateLimit(db, "other", 3, 60, t0 + 10)).allowed).toBe(true);
    expect((await hitRateLimit(db, "k", 3, 60, t0 + 61_000)).allowed).toBe(true);
  });
});
