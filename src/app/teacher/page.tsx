import type { Metadata } from "next";
import { BookOpen } from "lucide-react";
import { RolePortal } from "@/components/layout/role-portal";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { db } from "@/lib/db";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "Teacher dashboard" };

export default function TeacherHome() {
  return (
    <RolePortal roles={["TEACHER"]} navRole="TEACHER" path="/teacher" title="Dashboard">
      {async (user) => {
        const courses = await db.courseTeacher.findMany({
          where: { teacherId: user.id },
          select: { role: true, course: { select: { id: true, title: true, status: true } } },
        });
        return (
          <div className="flex flex-col gap-6">
            <p className="text-lg text-ink-700">Welcome, {user.name.split(" ")[0]}.</p>
            {courses.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                title="No courses assigned yet"
                description="An administrator assigns courses to teachers. They will appear here."
              />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {courses.map((c) => (
                  <Card key={c.course.id}>
                    <CardBody className="flex items-center justify-between gap-3">
                      <span className="font-semibold">{c.course.title}</span>
                      <Badge tone={c.course.status === "PUBLISHED" ? "success" : "neutral"}>
                        {c.course.status === "PUBLISHED" ? "Published" : c.course.status === "DRAFT" ? "Draft" : "Archived"}
                      </Badge>
                    </CardBody>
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
