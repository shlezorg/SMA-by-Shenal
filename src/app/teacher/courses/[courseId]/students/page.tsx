import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { ArrowLeft, Users } from "lucide-react";
import { RolePortal } from "@/components/layout/role-portal";
import { EmptyState } from "@/components/ui/empty-state";
import { Progress } from "@/components/ui/progress";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { db } from "@/lib/db";
import { getCourseForStaff, listCourseStudents } from "@/modules/teaching/content";
import { loadOr404, UUID_RE } from "@/modules/teaching/page-helpers";
import { TEACHING_ROLES } from "@/modules/teaching/roles";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "Students" };

const dateFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "Asia/Colombo" });

export default async function CourseStudentsPage({ params }: PageProps<"/teacher/courses/[courseId]/students">) {
  const { courseId } = await params;
  if (!UUID_RE.test(courseId)) notFound();
  return (
    <RolePortal roles={TEACHING_ROLES} navRole="TEACHER" path={`/teacher/courses/${courseId}/students`} navPath="/teacher" title="Students">
      {async (user) => {
        await connection();
        const course = await loadOr404(() => getCourseForStaff(db, user, courseId));
        const { totalLessons, students } = await listCourseStudents(db, user, courseId);
        return (
          <div className="flex flex-col gap-6">
            <Link href={`/teacher/courses/${courseId}`} className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-brand-700 hover:underline">
              <ArrowLeft className="size-4" aria-hidden="true" />
              Back to the course outline
            </Link>
            <header className="flex flex-col gap-1">
              <h2 className="text-2xl">{course.title}</h2>
              <p className="text-ink-600">
                {students.length === 1 ? "1 student" : `${students.length} students`} with active access ·{" "}
                {totalLessons === 1 ? "1 published lesson" : `${totalLessons} published lessons`}
              </p>
            </header>
            {students.length === 0 ? (
              <EmptyState icon={Users} title="No students in this course yet" description="Students appear here once they join the course or the academy approves their place." />
            ) : (
              <Table>
                <caption className="sr-only">Students and their progress in {course.title}</caption>
                <THead>
                  <TR>
                    <TH>Student</TH>
                    <TH className="w-1/3">Progress</TH>
                    <TH>Last active</TH>
                    <TH>Joined</TH>
                  </TR>
                </THead>
                <TBody>
                  {students.map((s) => (
                    <TR key={s.id}>
                      <TD>
                        <p className="font-semibold text-ink-900">{s.name}</p>
                        {s.studentCode && <p className="text-sm text-ink-500">{s.studentCode}</p>}
                      </TD>
                      <TD>
                        {totalLessons === 0 ? (
                          <span className="text-sm text-ink-500">No published lessons yet</span>
                        ) : (
                          <Progress value={Math.round((s.completed / totalLessons) * 100)} label={`${s.completed} of ${totalLessons} complete`} />
                        )}
                      </TD>
                      <TD className="text-sm">{s.lastActive ? dateFmt.format(s.lastActive) : <span className="text-ink-500">Not started</span>}</TD>
                      <TD className="text-sm">{dateFmt.format(s.enrolledAt)}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            )}
            <p className="text-sm text-ink-500">
              Only names, student codes and lesson progress are shown here. Guardian and contact details stay with the academy
              administrators.
            </p>
          </div>
        );
      }}
    </RolePortal>
  );
}
