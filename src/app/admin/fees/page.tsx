import type { Metadata } from "next";
import { Wallet } from "lucide-react";
import { Flash } from "@/components/admin/flash";
import { PlanForm } from "@/components/admin/plan-form";
import { RolePortal } from "@/components/layout/role-portal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { db } from "@/lib/db";
import { describeInterval, formatMoney } from "@/lib/money";
import { listCoursesForAdmin, listGradesForAdmin } from "@/modules/admin/academics";
import { listPlansForAdmin } from "@/modules/admin/plans";
import { ADMIN_PORTAL_ROLES } from "@/modules/admin/roles";
import { MEDIUM_LABEL } from "@/modules/public/catalogue";
import { createPlanAction, setPlanActiveAction, updatePlanAction } from "../actions";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "Fees" };

export default async function FeesPage({ searchParams }: PageProps<"/admin/fees">) {
  const sp = await searchParams;
  return (
    <RolePortal roles={ADMIN_PORTAL_ROLES} navRole="ACADEMY_ADMIN" path="/admin/fees" title="Fees">
      {async (viewer) => {
        const [plans, courses, grades] = await Promise.all([listPlansForAdmin(db, viewer), listCoursesForAdmin(db, viewer), listGradesForAdmin(db, viewer)]);
        return (
          <div className="flex flex-col gap-6">
            <Flash ok={sp.ok} error={sp.error} />
            <p className="max-w-prose text-ink-600">
              Active plans are listed on the public Fees page (a plan for an unpublished course stays hidden). Online payment
              arrives in a later stage; until then, record paid students by enrolling them from their account page.
            </p>
            {plans.length === 0 ? (
              <EmptyState icon={Wallet} title="No fee plans yet" description="Add the first plan below. The public Fees page will show it." />
            ) : (
              <ul className="flex flex-col gap-3">
                {plans.map((p) => {
                  const locked = p._count.payments + p._count.subscriptions > 0;
                  return (
                    <li key={p.id} className="rounded-[var(--radius-card)] border border-ink-200 bg-white p-4">
                      <div className="flex flex-wrap items-start gap-3">
                        <div className="flex-1">
                          <p className="font-semibold text-ink-900">
                            {p.name} {!p.isActive && <Badge tone="neutral">Inactive</Badge>}
                          </p>
                          <p className="text-ink-700">
                            {formatMoney(p.amountMinor, p.currency)} {describeInterval(p.interval, p.intervalCount)}
                            {p.trialDays > 0 && ` · ${p.trialDays}-day free trial`}
                          </p>
                          <p className="text-sm text-ink-500">
                            {[p.course?.title, p.grade?.name, p.medium && MEDIUM_LABEL[p.medium]].filter(Boolean).join(" · ")}
                            {p.course && p.course.status !== "PUBLISHED" && " (course not published, so hidden)"}
                          </p>
                        </div>
                        <form action={setPlanActiveAction}>
                          <input type="hidden" name="id" value={p.id} />
                          <input type="hidden" name="back" value="/admin/fees" />
                          <input type="hidden" name="active" value={String(!p.isActive)} />
                          <Button type="submit" size="sm" variant="ghost">
                            {p.isActive ? "Deactivate" : "Activate"}
                          </Button>
                        </form>
                      </div>
                      <details className="mt-3">
                        <summary className="cursor-pointer text-sm font-semibold text-brand-700">Edit plan</summary>
                        <div className="mt-4">
                          <PlanForm action={updatePlanAction} courses={courses} grades={grades} values={p} submit="Save plan" locked={locked} />
                        </div>
                      </details>
                    </li>
                  );
                })}
              </ul>
            )}
            <Card>
              <CardHeader>
                <CardTitle>Add a fee plan</CardTitle>
              </CardHeader>
              <CardBody>
                <PlanForm action={createPlanAction} courses={courses} grades={grades} submit="Add plan" />
              </CardBody>
            </Card>
          </div>
        );
      }}
    </RolePortal>
  );
}
