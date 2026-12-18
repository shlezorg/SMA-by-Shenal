import type { Metadata } from "next";
import { BookOpen } from "lucide-react";
import { RolePortal } from "@/components/layout/role-portal";
import { Card, CardBody } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { db } from "@/lib/db";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "Student dashboard" };

export default function StudentHome() {
  return (
    <RolePortal roles={["STUDENT"]} navRole="STUDENT" path="/student" title="Dashboard">
      {async (user) => {
        const enrolments = await db.enrolment.findMany({
          where: { studentId: user.id, status: "ACTIVE" },
          select: { id: true, course: { select: { title: true } } },
        });
        return (
          <div className="flex flex-col gap-6">
            <p className="text-lg text-ink-700">Welcome, {user.name.split(" ")[0]}.</p>
            {enrolments.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                title="You’re not enrolled in a course yet"
                description="Once you are enrolled, your lessons, practice and live classes will appear here."
              />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {enrolments.map((e) => (
                  <Card key={e.id}>
                    <CardBody className="font-semibold">{e.course.title}</CardBody>
                  </Card>
                ))}
              </div>
            )}
          </div>
        );
      }}
    </RolePortal>
  );
}
