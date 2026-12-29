import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, Plus } from "lucide-react";
import { Flash } from "@/components/admin/flash";
import { PublishBadge } from "@/components/admin/status-badge";
import { RolePortal } from "@/components/layout/role-portal";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { db } from "@/lib/db";
import { listCoursesForAdmin } from "@/modules/admin/academics";
import { ADMIN_PORTAL_ROLES } from "@/modules/admin/roles";
import { MEDIUM_LABEL } from "@/modules/public/catalogue";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "Courses" };

export default async function CoursesPage({ searchParams }: PageProps<"/admin/courses">) {
  const sp = await searchParams;
  return (
    <RolePortal roles={ADMIN_PORTAL_ROLES} navRole="ACADEMY_ADMIN" path="/admin/courses" title="Courses">
      {async (viewer) => {
        const courses = await listCoursesForAdmin(db, viewer);
        return (
          <div className="flex flex-col gap-6">
            <Flash ok={sp.ok} error={sp.error} />
            <ButtonLink href="/admin/courses/new" className="self-start">
              <Plus aria-hidden="true" />
              New course
            </ButtonLink>
            {courses.length === 0 ? (
              <EmptyState icon={BookOpen} title="No courses yet" description="Create the first course, assign a teacher, and publish it when its lessons are ready." />
            ) : (
              <Table>
                <caption className="sr-only">All courses</caption>
                <THead>
                  <TR>
                    <TH>Course</TH>
                    <TH>Status</TH>
                    <TH>Teachers</TH>
                    <TH className="text-right">Active students</TH>
                  </TR>
                </THead>
                <TBody>
                  {courses.map((c) => (
                    <TR key={c.id}>
                      <TD className="min-w-64">
                        <Link href={`/admin/courses/${c.id}`} className="font-semibold text-ink-900 hover:text-brand-700">
                          {c.title}
                        </Link>
                        <p className="text-sm text-ink-500">
                          {c.grade.name} · {MEDIUM_LABEL[c.medium]}
                          {c.isFree && " · Free"}
                        </p>
                      </TD>
                      <TD>
                        <PublishBadge status={c.status} />
                      </TD>
                      <TD className="text-sm">{c.teachers.length ? c.teachers.join(", ") : <span className="text-warning-700">None assigned</span>}</TD>
                      <TD className="text-right tabular-nums">{c.activeStudents}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            )}
          </div>
        );
      }}
    </RolePortal>
  );
}
