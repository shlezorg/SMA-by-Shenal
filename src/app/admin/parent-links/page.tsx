import type { Metadata } from "next";
import Link from "next/link";
import { Check, Link2, X } from "lucide-react";
import { Flash } from "@/components/admin/flash";
import { RolePortal } from "@/components/layout/role-portal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { db } from "@/lib/db";
import { listPendingParentLinks } from "@/modules/accounts/parents";
import { relationshipLabel } from "@/modules/accounts/relationships";
import { ADMIN_PORTAL_ROLES } from "@/modules/admin/roles";
import { decideParentLinkAction } from "../actions";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "Parent links" };

const dateFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "Asia/Colombo" });

function Match({ ok, label }: { ok: boolean | null; label: string }) {
  if (ok === null) {
    return <span className="inline-flex items-center gap-1 text-xs font-semibold text-ink-500">{label}: student gave none</span>;
  }
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-semibold ${ok ? "text-success-700" : "text-ink-500"}`}>
      {ok ? <Check className="size-3.5" aria-hidden="true" /> : <X className="size-3.5" aria-hidden="true" />}
      {label} {ok ? "matches" : "differs"}
    </span>
  );
}

export default async function ParentLinksPage({ searchParams }: PageProps<"/admin/parent-links">) {
  const sp = await searchParams;
  return (
    <RolePortal roles={ADMIN_PORTAL_ROLES} navRole="ACADEMY_ADMIN" path="/admin/parent-links" title="Parent links">
      {async (viewer) => {
        const links = await listPendingParentLinks(db, viewer);
        return (
          <div className="flex flex-col gap-6">
            <Flash ok={sp.ok} error={sp.error} />
            <p className="max-w-2xl text-ink-600">
              Approve a link only when you’re sure this person is the student’s parent or guardian: they will see the student’s
              courses and progress. Compare with the guardian details the student registered with, and call if in doubt.
            </p>
            {links.length === 0 ? (
              <EmptyState icon={Link2} title="No link requests waiting" description="When a parent asks to be linked to a student, the request appears here." />
            ) : (
              <ul className="flex flex-col gap-4">
                {links.map((l) => {
                  const g = l.student.studentProfile;
                  return (
                    <li key={l.id} className="grid gap-4 rounded-[var(--radius-card)] border border-ink-200 bg-white p-5 md:grid-cols-[1fr_1fr_auto]">
                      <div className="flex flex-col gap-1">
                        <p className="text-xs font-semibold tracking-wide text-ink-500 uppercase">Parent account</p>
                        <Link href={`/admin/users/${l.parent.id}`} className="font-semibold text-ink-900 hover:text-brand-700">
                          {l.parent.name}
                        </Link>
                        <p className="text-sm text-ink-600">{l.parent.email}</p>
                        <p className="text-sm text-ink-600">{l.parent.parentProfile?.phone ?? "No phone given"}</p>
                        <p className="text-sm text-ink-600">
                          {relationshipLabel(l.relationship)} · asked {dateFmt.format(l.createdAt)}
                          {l.parent.status === "PENDING" && " · new account"}
                        </p>
                      </div>
                      <div className="flex flex-col gap-1">
                        <p className="text-xs font-semibold tracking-wide text-ink-500 uppercase">Student and registered guardian</p>
                        <Link href={`/admin/users/${l.student.id}`} className="font-semibold text-ink-900 hover:text-brand-700">
                          {l.student.name}
                        </Link>
                        <p className="text-sm text-ink-600">{[g?.studentCode, g?.grade?.name].filter(Boolean).join(" · ")}</p>
                        <p className="text-sm text-ink-600">
                          Guardian: {g?.guardianName ?? "not given"}, {g?.guardianPhone ?? "no phone"}
                          {g?.guardianEmail ? `, ${g.guardianEmail}` : ""}
                        </p>
                        <div className="flex flex-wrap gap-3 pt-1">
                          <Match ok={l.matches.name} label="Name" />
                          <Match ok={l.matches.phone} label="Phone" />
                          <Match ok={l.matches.email} label="Email" />
                        </div>
                        {l.student.status !== "ACTIVE" && <Badge tone="warning" className="self-start">Student account not active</Badge>}
                      </div>
                      <div className="flex items-start gap-2 md:flex-col">
                        {(["approve", "reject"] as const).map((d) => (
                          <form key={d} action={decideParentLinkAction}>
                            <input type="hidden" name="id" value={l.id} />
                            <input type="hidden" name="decision" value={d} />
                            <input type="hidden" name="back" value="/admin/parent-links" />
                            <Button type="submit" size="sm" variant={d === "approve" ? "primary" : "ghost"}>
                              {d === "approve" ? "Approve link" : "Reject"}
                            </Button>
                          </form>
                        ))}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      }}
    </RolePortal>
  );
}
