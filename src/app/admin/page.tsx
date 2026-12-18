import type { Metadata } from "next";
import { GraduationCap, UserCheck, Users } from "lucide-react";
import { RolePortal } from "@/components/layout/role-portal";
import { ButtonLink } from "@/components/ui/button";
import { Stat } from "@/components/ui/stat";
import { db } from "@/lib/db";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "Admin dashboard" };

export default function AdminHome() {
  return (
    <RolePortal roles={["SUPER_ADMIN", "ACADEMY_ADMIN"]} navRole="ACADEMY_ADMIN" path="/admin" title="Dashboard">
      {async () => {
        const [pending, activeStudents, teachers] = await Promise.all([
          db.user.count({ where: { status: "PENDING", roles: { some: { role: "STUDENT" } } } }),
          db.user.count({ where: { status: "ACTIVE", roles: { some: { role: "STUDENT" } } } }),
          db.user.count({ where: { status: "ACTIVE", roles: { some: { role: "TEACHER" } } } }),
        ]);
        return (
          <div className="flex flex-col gap-6">
            <div className="grid gap-4 sm:grid-cols-3">
              <Stat label="Registrations awaiting approval" value={pending} icon={UserCheck} />
              <Stat label="Active students" value={activeStudents} icon={GraduationCap} />
              <Stat label="Active teachers" value={teachers} icon={Users} />
            </div>
            {pending > 0 && (
              <div>
                <ButtonLink href="/admin/registrations">Review registrations</ButtonLink>
              </div>
            )}
          </div>
        );
      }}
    </RolePortal>
  );
}
