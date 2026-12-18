import type { Metadata } from "next";
import { BookOpenCheck, GraduationCap, Inbox, UserCheck, Users } from "lucide-react";
import { RolePortal } from "@/components/layout/role-portal";
import { ButtonLink } from "@/components/ui/button";
import { Stat } from "@/components/ui/stat";
import { db } from "@/lib/db";
import { countNewEnquiries } from "@/modules/public/enquiries";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "Admin dashboard" };

export default function AdminHome() {
  return (
    <RolePortal roles={["SUPER_ADMIN", "ACADEMY_ADMIN"]} navRole="ACADEMY_ADMIN" path="/admin" title="Dashboard">
      {async (viewer) => {
        const [pending, activeStudents, teachers, enquiries, courseRequests] = await Promise.all([
          db.user.count({ where: { status: "PENDING", roles: { some: { role: "STUDENT" } } } }),
          db.user.count({ where: { status: "ACTIVE", roles: { some: { role: "STUDENT" } } } }),
          db.user.count({ where: { status: "ACTIVE", roles: { some: { role: "TEACHER" } } } }),
          countNewEnquiries(db, viewer),
          db.enrolment.count({ where: { status: "PENDING" } }),
        ]);
        return (
          <div className="flex flex-col gap-6">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <Stat label="Registrations awaiting approval" value={pending} icon={UserCheck} />
              <Stat label="Active students" value={activeStudents} icon={GraduationCap} />
              <Stat label="Active teachers" value={teachers} icon={Users} />
              <Stat label="Course requests" value={courseRequests} icon={BookOpenCheck} />
              <Stat label="New contact messages" value={enquiries} icon={Inbox} />
            </div>
            {(pending > 0 || enquiries > 0 || courseRequests > 0) && (
              <div className="flex flex-wrap gap-3">
                {pending > 0 && <ButtonLink href="/admin/registrations">Review registrations</ButtonLink>}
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
