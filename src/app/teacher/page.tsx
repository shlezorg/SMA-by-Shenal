import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, FileCheck2, FilePen, Users } from "lucide-react";
import { RolePortal } from "@/components/layout/role-portal";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Stat } from "@/components/ui/stat";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { db } from "@/lib/db";
import { MEDIUM_LABEL } from "@/modules/public/catalogue";
import { listManagedCourses } from "@/modules/teaching/content";
import { TEACHING_ROLES } from "@/modules/teaching/roles";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "Teacher dashboard" };

const statusBadge = {
  PUBLISHED: { tone: "success", label: "Published" },
  DRAFT: { tone: "neutral", label: "Draft" },
  ARCHIVED: { tone: "warning", label: "Archived" },
} as const;

export default function TeacherHome() {
  return (
    <RolePortal roles={TEACHING_ROLES} navRole="TEACHER" path="/teacher" navPath="/teacher" title="Course content">
      {async (user) => {
        const courses = await listManagedCourses(db, user);
        const isAdmin = user.roles.some((r) => r === "SUPER_ADMIN" || r === "ACADEMY_ADMIN");
        if (courses.length === 0) {
          return (
            <EmptyState
              icon={BookOpen}
              title={isAdmin ? "No courses yet" : "No courses assigned yet"}
              description={
                isAdmin
                  ? "Courses are created by an administrator. Once a course exists, its lessons are built here."
                  : "An administrator assigns courses to teachers. They will appear here."
              }
            />
          );
        }
        const sum = (k: "activeStudents" | "publishedLessons" | "draftLessons") => courses.reduce((n, c) => n + c[k], 0);
        return (
          <div className="flex flex-col gap-8">
            <p className="text-lg text-ink-700">
              Welcome, {user.name.split(" ")[0]}. {isAdmin ? "As an administrator you can edit every course." : "These are the courses you teach."}
            </p>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Stat label="Courses" value={courses.length} icon={BookOpen} />
              <Stat label="Published lessons" value={sum("publishedLessons")} icon={FileCheck2} />
              <Stat label="Draft lessons" value={sum("draftLessons")} icon={FilePen} hint="Students can’t see drafts." />
              <Stat label="Active students" value={sum("activeStudents")} icon={Users} hint="Counted once per course." />
            </div>
            <Table>
              <caption className="sr-only">Courses you can edit</caption>
              <THead>
                <TR>
                  <TH>Course</TH>
                  <TH>Status</TH>
                  <TH className="text-right">Lessons</TH>
                  <TH className="text-right">Students</TH>
                  <TH>
                    <span className="sr-only">Actions</span>
                  </TH>
                </TR>
              </THead>
              <TBody>
                {courses.map((c) => (
                  <TR key={c.id}>
                    <TD>
                      <Link href={`/teacher/courses/${c.id}`} className="font-semibold text-ink-900 hover:text-brand-700">
                        {c.title}
                      </Link>
                      <p className="text-sm text-ink-500">
                        {c.grade.name} · {MEDIUM_LABEL[c.medium]}
                      </p>
                    </TD>
                    <TD>
                      <Badge tone={statusBadge[c.status].tone}>{statusBadge[c.status].label}</Badge>
                    </TD>
                    <TD className="text-right tabular-nums">
                      {c.publishedLessons}
                      {c.draftLessons > 0 && <span className="text-ink-500"> + {c.draftLessons} draft</span>}
                    </TD>
                    <TD className="text-right tabular-nums">{c.activeStudents}</TD>
                    <TD>
                      <div className="flex justify-end gap-2">
                        <ButtonLink href={`/teacher/courses/${c.id}`} size="sm" variant="subtle">
                          Edit lessons
                        </ButtonLink>
                        <ButtonLink href={`/teacher/courses/${c.id}/students`} size="sm" variant="ghost">
                          Students
                        </ButtonLink>
                      </div>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
        );
      }}
    </RolePortal>
  );
}
