import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, FileCheck2, FilePen, Users } from "lucide-react";
import { RolePortal } from "@/components/layout/role-portal";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Stat } from "@/components/ui/stat";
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
            <ul className="flex flex-col gap-3" aria-label="Courses you can edit">
              {courses.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-4 rounded-[var(--radius-card)] border border-ink-200 bg-white p-4">
                  <div className="min-w-0 flex-1 basis-64">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/teacher/courses/${c.id}`} className="font-semibold text-ink-900 hover:text-brand-700">
                        {c.title}
                      </Link>
                      <Badge tone={statusBadge[c.status].tone}>{statusBadge[c.status].label}</Badge>
                    </div>
                    <p className="text-sm text-ink-500">
                      {c.grade.name} · {MEDIUM_LABEL[c.medium]} · {c.publishedLessons} published lesson{c.publishedLessons === 1 ? "" : "s"}
                      {c.draftLessons > 0 && `, ${c.draftLessons} draft`} · {c.activeStudents} student{c.activeStudents === 1 ? "" : "s"}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <ButtonLink href={`/teacher/courses/${c.id}`} size="sm" variant="subtle">
                      Edit lessons
                    </ButtonLink>
                    <ButtonLink href={`/teacher/courses/${c.id}/students`} size="sm" variant="ghost">
                      Students
                    </ButtonLink>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        );
      }}
    </RolePortal>
  );
}
