import type { Metadata } from "next";
import { CourseForm } from "@/components/admin/course-form";
import { Flash } from "@/components/admin/flash";
import { RolePortal } from "@/components/layout/role-portal";
import { db } from "@/lib/db";
import { listGradesForAdmin } from "@/modules/admin/academics";
import { ADMIN_PORTAL_ROLES } from "@/modules/admin/roles";
import { createCourseAction } from "../../actions";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "New course" };

export default async function NewCoursePage({ searchParams }: PageProps<"/admin/courses/new">) {
  const sp = await searchParams;
  return (
    <RolePortal roles={ADMIN_PORTAL_ROLES} navRole="ACADEMY_ADMIN" path="/admin/courses/new" navPath="/admin/courses" title="New course">
      {async (viewer) => {
        const grades = await listGradesForAdmin(db, viewer);
        return (
          <div className="flex flex-col gap-6">
            <Flash error={sp.error} />
            <p className="max-w-2xl text-ink-600">New courses start as drafts, so students don’t see them until you publish.</p>
            <CourseForm action={createCourseAction} back="/admin/courses/new" grades={grades} submit="Create course" />
          </div>
        );
      }}
    </RolePortal>
  );
}
