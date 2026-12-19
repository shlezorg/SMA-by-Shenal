import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { UserPlus, Users } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { RolePortal } from "@/components/layout/role-portal";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { db } from "@/lib/db";
import { listMyChildren } from "@/modules/accounts/parents";
import { relationshipLabel } from "@/modules/accounts/relationships";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "Parent dashboard" };

const dateFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "Asia/Colombo" });

export default function ParentHome() {
  return (
    <RolePortal roles={["PARENT"]} navRole="PARENT" path="/parent" title="Dashboard">
      {async (user) => {
        await connection();
        const { children, pending } = await listMyChildren(db, user);
        return (
          <div className="flex flex-col gap-6">
            <p className="text-lg text-ink-700">Welcome, {user.name.split(" ")[0]}.</p>
            {pending.length > 0 && (
              <Alert tone="warning" title="Waiting for the academy">
                {pending.map((p) => (
                  <span key={p.id} className="block">
                    Your link to {p.name} hasn’t been confirmed yet.
                  </span>
                ))}
              </Alert>
            )}
            {children.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No linked children yet"
                description={pending.length ? "You’ll see your child here once the academy confirms the link." : "Ask to link your child using their student code."}
              />
            ) : (
              <ul className="grid gap-4 sm:grid-cols-2">
                {children.map((c) => (
                  <li key={c.id} className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-ink-200 bg-white p-5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/parent/children/${c.id}`} className="text-lg font-bold text-ink-900 hover:text-brand-700">
                        {c.name}
                      </Link>
                      <Badge tone="neutral">{relationshipLabel(c.relationship)}</Badge>
                    </div>
                    <p className="text-sm text-ink-600">
                      {[c.grade, c.studentCode].filter(Boolean).join(" · ")}
                    </p>
                    <p className="text-sm text-ink-700">
                      {c.activeCourses === 0 ? "Not in a course yet" : `${c.activeCourses} course${c.activeCourses === 1 ? "" : "s"}`} ·{" "}
                      {c.lastActive ? `last studied ${dateFmt.format(c.lastActive)}` : "hasn’t started a lesson yet"}
                    </p>
                    <ButtonLink href={`/parent/children/${c.id}`} size="sm" variant="subtle" className="self-start">
                      See progress
                    </ButtonLink>
                  </li>
                ))}
              </ul>
            )}
            <ButtonLink href="/parent/link" variant="secondary" className="self-start">
              <UserPlus aria-hidden="true" />
              Link another child
            </ButtonLink>
          </div>
        );
      }}
    </RolePortal>
  );
}
