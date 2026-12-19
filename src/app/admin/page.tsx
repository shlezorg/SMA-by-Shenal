import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, BookOpenCheck, GraduationCap, Inbox, Link2, ListChecks, UserCheck, Users } from "lucide-react";
import { RolePortal } from "@/components/layout/role-portal";
import { ButtonLink } from "@/components/ui/button";
import { Stat } from "@/components/ui/stat";
import { db } from "@/lib/db";
import { ADMIN_PORTAL_ROLES } from "@/modules/admin/roles";
import { countNewEnquiries } from "@/modules/public/enquiries";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "Admin dashboard" };

export default function AdminHome() {
  return (
    <RolePortal roles={ADMIN_PORTAL_ROLES} navRole="ACADEMY_ADMIN" path="/admin" title="Dashboard">
      {async (viewer) => {
        const [pending, activeStudents, teachers, enquiries, courseRequests, publishedCourses, draftCourses, unassigned, activeEnrolments, parentLinks] = await Promise.all([
          db.user.count({ where: { status: "PENDING", roles: { some: { role: "STUDENT" } } } }),
          db.user.count({ where: { status: "ACTIVE", roles: { some: { role: "STUDENT" } } } }),
          db.user.count({ where: { status: "ACTIVE", roles: { some: { role: "TEACHER" } } } }),
          countNewEnquiries(db, viewer),
          db.enrolment.count({ where: { status: "PENDING" } }),
          db.course.count({ where: { status: "PUBLISHED" } }),
          db.course.count({ where: { status: "DRAFT" } }),
          db.course.count({ where: { status: { not: "ARCHIVED" }, teachers: { none: {} } } }),
          db.enrolment.count({ where: { status: "ACTIVE" } }),
          db.parentStudentLink.count({ where: { status: "PENDING" } }),
        ]);
        return (
          <div className="flex flex-col gap-6">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <Stat label="Registrations awaiting approval" value={pending} icon={UserCheck} />
              <Stat label="Active students" value={activeStudents} icon={GraduationCap} />
              <Stat label="Active teachers" value={teachers} icon={Users} />
              <Stat label="Course requests" value={courseRequests} icon={BookOpenCheck} />
              <Stat label="Parent link requests" value={parentLinks} icon={Link2} />
              <Stat label="New contact messages" value={enquiries} icon={Inbox} />
              <Stat label="Published courses" value={publishedCourses} icon={BookOpen} hint={draftCourses ? `${draftCourses} more in draft` : undefined} />
              <Stat label="Active course places" value={activeEnrolments} icon={ListChecks} hint="One per student per course." />
            </div>
            {unassigned > 0 && (
              <p className="text-sm text-warning-700">
                {unassigned === 1 ? "1 course has" : `${unassigned} courses have`} no teacher assigned.{" "}
                <Link href="/admin/courses" className="font-semibold underline">
                  Open courses
                </Link>
              </p>
            )}
            {(pending > 0 || enquiries > 0 || courseRequests > 0 || parentLinks > 0) && (
              <div className="flex flex-wrap gap-3">
                {pending > 0 && <ButtonLink href="/admin/registrations">Review registrations</ButtonLink>}
                {parentLinks > 0 && (
                  <ButtonLink href="/admin/parent-links" variant="secondary">
                    Review parent links
                  </ButtonLink>
                )}
                {courseRequests > 0 && (
                  <ButtonLink href="/admin/enrolments" variant="secondary">
                    Review course requests
                  </ButtonLink>
                )}
                {enquiries > 0 && (
                  <ButtonLink href="/admin/enquiries" variant="secondary">
                    Read messages
                  </ButtonLink>
                )}
              </div>
            )}
          </div>
        );
      }}
    </RolePortal>
  );
}
