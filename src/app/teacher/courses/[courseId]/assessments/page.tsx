import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ClipboardCheck, Plus } from "lucide-react";
import { AssessmentFlash } from "@/components/assessments/flash";
import { RolePortal } from "@/components/layout/role-portal";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { db } from "@/lib/db";
import { listAssessments } from "@/modules/assessments/assessments";
import { KIND_LABEL, STATUS_BADGE } from "@/modules/assessments/labels";
import { getCourseForStaff } from "@/modules/teaching/content";
import { loadOr404, UUID_RE } from "@/modules/teaching/page-helpers";
import { TEACHING_ROLES } from "@/modules/teaching/roles";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "Quizzes" };

const dateFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Colombo" });

export default async function QuizzesPage({ params, searchParams }: PageProps<"/teacher/courses/[courseId]/assessments">) {
  const { courseId } = await params;
  if (!UUID_RE.test(courseId)) notFound();
  const sp = await searchParams;
  return (
    <RolePortal roles={TEACHING_ROLES} navRole="TEACHER" path={`/teacher/courses/${courseId}/assessments`} navPath="/teacher" title="Quizzes">
      {async (user) => {
        const course = await loadOr404(() => getCourseForStaff(db, user, courseId));
        const list = await listAssessments(db, user, courseId);
        return (
          <div className="flex flex-col gap-6">
            <Link href={`/teacher/courses/${courseId}`} className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-brand-700 hover:underline">
              <ArrowLeft className="size-4" aria-hidden="true" />
              {course.title}
            </Link>
            <header className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-2xl">Quizzes and exams</h2>
                <p className="text-ink-600">Built from published questions in the question bank, and marked automatically.</p>
              </div>
              <ButtonLink href={`/teacher/courses/${courseId}/assessments/new`} size="sm">
                <Plus aria-hidden="true" />
                New quiz
              </ButtonLink>
            </header>
            <AssessmentFlash ok={sp.ok} error={sp.error} />
            {list.length === 0 ? (
              <EmptyState icon={ClipboardCheck} title="No quizzes yet" description="Create a quiz, choose questions from the question bank, then publish it for your students." />
            ) : (
              <ul className="flex flex-col gap-3">
                {list.map((a) => (
                  <li key={a.id} className="flex flex-col gap-2 rounded-[var(--radius-card)] border border-ink-200 bg-white p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/teacher/assessments/${a.id}`} className="text-lg font-bold text-ink-900 hover:text-brand-700">
                        {a.title}
                      </Link>
                      <Badge tone={STATUS_BADGE[a.status].tone}>{STATUS_BADGE[a.status].label}</Badge>
                      <Badge tone="neutral">{KIND_LABEL[a.type]}</Badge>
                    </div>
                    <p className="text-sm text-ink-600">
                      {a._count.questions} question{a._count.questions === 1 ? "" : "s"} · {a._count.attempts} attempt{a._count.attempts === 1 ? "" : "s"}
                      {a.timeLimitSec ? ` · ${a.timeLimitSec / 60} min` : " · untimed"}
                      {a.closesAt ? ` · closes ${dateFmt.format(a.closesAt)}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      }}
    </RolePortal>
  );
}
