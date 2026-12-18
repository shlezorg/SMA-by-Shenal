import type { Metadata } from "next";
import Link from "next/link";
import { UserPlus, Users } from "lucide-react";
import { Flash } from "@/components/admin/flash";
import { UserStatusBadge } from "@/components/admin/status-badge";
import { RolePortal } from "@/components/layout/role-portal";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select } from "@/components/ui/input";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { roleLabel } from "@/config/navigation";
import type { RoleName } from "@/generated/prisma/enums";
import { hasPermission } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { listUsers } from "@/modules/admin/users";
import { ADMIN_PORTAL_ROLES } from "@/modules/admin/roles";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "Users" };

const ROLES = ["STUDENT", "PARENT", "TEACHER", "ACADEMY_ADMIN", "SUPER_ADMIN"] as const;
const STATUSES = ["ACTIVE", "PENDING", "SUSPENDED", "DEACTIVATED"] as const;
const dateFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "Asia/Colombo" });

function one<T extends string>(v: string | string[] | undefined, allowed: readonly T[]): T | undefined {
  return typeof v === "string" && (allowed as readonly string[]).includes(v) ? (v as T) : undefined;
}

export default async function UsersPage({ searchParams }: PageProps<"/admin/users">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 100) : "";
  const role = one(sp.role, ROLES);
  const status = one(sp.status, STATUSES);
  const page = Math.max(1, Number(typeof sp.page === "string" ? sp.page : 1) || 1);
  const qs = (p: number) => `?${new URLSearchParams({ ...(q && { q }), ...(role && { role }), ...(status && { status }), page: String(p) })}`;
  return (
    <RolePortal roles={ADMIN_PORTAL_ROLES} navRole="ACADEMY_ADMIN" path="/admin/users" title="Users">
      {async (viewer) => {
        const result = await listUsers(db, viewer, { q, role, status, page });
        return (
          <div className="flex flex-col gap-6">
            <Flash ok={sp.ok} error={sp.error} />
            <div className="flex flex-wrap items-end justify-between gap-4">
              <form className="flex flex-wrap items-end gap-3" role="search">
                <Input name="q" defaultValue={q} placeholder="Name, email or student code" aria-label="Search users" className="w-64" />
                <Select name="role" defaultValue={role ?? ""} aria-label="Role" className="w-48">
                  <option value="">All roles</option>
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {roleLabel[r]}
                    </option>
                  ))}
                </Select>
                <Select name="status" defaultValue={status ?? ""} aria-label="Status" className="w-44">
                  <option value="">Any status</option>
                  <option value="ACTIVE">Active</option>
                  <option value="PENDING">Awaiting approval</option>
                  <option value="SUSPENDED">Suspended</option>
                  <option value="DEACTIVATED">Closed</option>
                </Select>
                <Button type="submit" variant="secondary">
                  Search
                </Button>
              </form>
              {hasPermission(viewer, "teachers.manage") && (
                <ButtonLink href="/admin/users/new">
                  <UserPlus aria-hidden="true" />
                  Add staff member
                </ButtonLink>
              )}
            </div>
            {result.users.length === 0 ? (
              <EmptyState icon={Users} title="No accounts match" description="Try a different name, email or filter." />
            ) : (
              <>
                <p className="text-sm text-ink-600">
                  {result.total} account{result.total === 1 ? "" : "s"}
                </p>
                <Table>
                  <caption className="sr-only">Accounts</caption>
                  <THead>
                    <TR>
                      <TH>Name</TH>
                      <TH>Roles</TH>
                      <TH>Status</TH>
                      <TH>Joined</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {result.users.map((u) => (
                      <TR key={u.id}>
                        <TD>
                          <Link href={`/admin/users/${u.id}`} className="font-semibold text-ink-900 hover:text-brand-700">
                            {u.name}
                          </Link>
                          <p className="text-sm text-ink-500">
                            {u.email}
                            {u.studentProfile && ` · ${u.studentProfile.studentCode}${u.studentProfile.grade ? ` · ${u.studentProfile.grade.name}` : ""}`}
                          </p>
                        </TD>
                        <TD className="text-sm">{u.roles.map((r: RoleName) => roleLabel[r]).join(", ")}</TD>
                        <TD>
                          <UserStatusBadge status={u.status} />
                        </TD>
                        <TD className="text-sm">{dateFmt.format(u.createdAt)}</TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
                {result.pages > 1 && (
                  <nav aria-label="Pages" className="flex items-center gap-3">
                    {page > 1 && (
                      <ButtonLink href={`/admin/users${qs(page - 1)}`} variant="ghost" size="sm">
                        Previous
                      </ButtonLink>
                    )}
                    <span className="text-sm text-ink-600">
                      Page {result.page} of {result.pages}
                    </span>
                    {page < result.pages && (
                      <ButtonLink href={`/admin/users${qs(page + 1)}`} variant="ghost" size="sm">
                        Next
                      </ButtonLink>
                    )}
                  </nav>
                )}
              </>
            )}
          </div>
        );
      }}
    </RolePortal>
  );
}
