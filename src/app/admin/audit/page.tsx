import type { Metadata } from "next";
import Link from "next/link";
import { ScrollText } from "lucide-react";
import { RolePortal } from "@/components/layout/role-portal";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { db } from "@/lib/db";
import { ADMIN_PORTAL_ROLES } from "@/modules/admin/roles";
import { listAuditLog } from "@/modules/admin/users";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "Audit log" };

const dateTimeFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Colombo" });

function entityHref(type: string, id: string | null) {
  if (!id) return null;
  if (type === "user") return `/admin/users/${id}`;
  if (type === "course") return `/admin/courses/${id}`;
  if (type === "lesson") return `/teacher/lessons/${id}`;
  return null;
}

function summary(v: unknown) {
  if (!v || typeof v !== "object") return "";
  return Object.entries(v as Record<string, unknown>)
    .map(([k, x]) => `${k}: ${typeof x === "object" ? JSON.stringify(x) : String(x)}`)
    .join(", ")
    .slice(0, 160);
}

export default async function AuditPage({ searchParams }: PageProps<"/admin/audit">) {
  const sp = await searchParams;
  const action = typeof sp.action === "string" ? sp.action.slice(0, 60) : "";
  const page = Math.max(1, Number(typeof sp.page === "string" ? sp.page : 1) || 1);
  const qs = (p: number) => `?${new URLSearchParams({ ...(action && { action }), page: String(p) })}`;
  return (
    <RolePortal roles={ADMIN_PORTAL_ROLES} navRole="ACADEMY_ADMIN" path="/admin/audit" title="Audit log">
      {async (viewer) => {
        const log = await listAuditLog(db, viewer, { page, action });
        return (
          <div className="flex flex-col gap-6">
            <p className="max-w-2xl text-ink-600">
              Every approval, role change, status change and publishing decision is recorded here with who made it. Entries
              can’t be edited or deleted.
            </p>
            <form className="flex flex-wrap items-end gap-3" role="search">
              <Input name="action" defaultValue={action} placeholder="Action starts with, e.g. role. or course." aria-label="Filter by action" className="w-80" />
              <Button type="submit" variant="secondary">
                Filter
              </Button>
            </form>
            {log.rows.length === 0 ? (
              <EmptyState icon={ScrollText} title="Nothing recorded" description={action ? "No entries match that filter." : "Changes will appear here as they happen."} />
            ) : (
              <>
                <Table>
                  <caption className="sr-only">Audit log</caption>
                  <THead>
                    <TR>
                      <TH>When</TH>
                      <TH>Who</TH>
                      <TH>Action</TH>
                      <TH>Change</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {log.rows.map((r) => {
                      const href = entityHref(r.entityType, r.entityId);
                      return (
                        <TR key={r.id}>
                          <TD className="text-sm whitespace-nowrap tabular-nums">{dateTimeFmt.format(r.createdAt)}</TD>
                          <TD className="text-sm">{r.actor ? <Link href={`/admin/users/${r.actor.id}`} className="hover:text-brand-700">{r.actor.name}</Link> : "System"}</TD>
                          <TD className="text-sm">
                            <code>{r.action}</code>
                            {href && (
                              <>
                                {" "}
                                <Link href={href} className="text-brand-700 underline">
                                  open
                                </Link>
                              </>
                            )}
                          </TD>
                          <TD className="text-xs text-ink-600">
                            {r.before ? <p>Before: {summary(r.before)}</p> : null}
                            {r.after ? <p>After: {summary(r.after)}</p> : null}
                          </TD>
                        </TR>
                      );
                    })}
                  </TBody>
                </Table>
                {log.pages > 1 && (
                  <nav aria-label="Pages" className="flex items-center gap-3">
                    {page > 1 && <ButtonLink href={`/admin/audit${qs(page - 1)}`} variant="ghost" size="sm">Newer</ButtonLink>}
                    <span className="text-sm text-ink-600">Page {log.page} of {log.pages}</span>
                    {page < log.pages && <ButtonLink href={`/admin/audit${qs(page + 1)}`} variant="ghost" size="sm">Older</ButtonLink>}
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
