import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AttemptReview } from "@/components/assessments/attempt-review";
import { TakeQuiz } from "@/components/assessments/take-quiz";
import { RolePortal } from "@/components/layout/role-portal";
import { RichText } from "@/components/ui/rich-text";
import { db } from "@/lib/db";
import { getAttemptResult, getAttemptToTake } from "@/modules/assessments/attempts";
import { AssessmentNotFoundError } from "@/modules/assessments/errors";
import { UUID_RE } from "@/modules/teaching/page-helpers";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "Quiz" };

export default async function AttemptPage({ params }: PageProps<"/student/attempts/[attemptId]">) {
  const { attemptId } = await params;
  if (!UUID_RE.test(attemptId)) notFound();
  return (
    <RolePortal roles={["STUDENT"]} navRole="STUDENT" path={`/student/attempts/${attemptId}`} navPath="/student/courses" title="Quiz">
      {async (user) => {
        const take = await getAttemptToTake(db, user, attemptId).catch((e) => {
          if (e instanceof AssessmentNotFoundError) notFound();
          throw e;
        });
        if (!take.finished) {
          return (
            <div className="flex max-w-3xl flex-col gap-5">
              <Link href={`/student/courses/${take.course.slug}#quizzes`} className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-brand-700 hover:underline">
                <ArrowLeft className="size-4" aria-hidden="true" />
                {take.course.title}
              </Link>
              <header className="flex flex-col gap-2">
                <h2 className="text-2xl">{take.title}</h2>
                {take.instructions && <RichText source={take.instructions} />}
              </header>
              <TakeQuiz
                attemptId={take.id}
                deadlineAt={take.deadlineAt?.toISOString() ?? null}
                questions={take.questions.map((q) => ({
                  id: q.id,
                  position: q.position,
                  type: q.type,
                  marks: q.marks,
                  saved: q.saved,
                  stem: <RichText source={q.stem} />,
                  options: q.options.map((o) => ({ id: o.id, content: <RichText source={o.content} /> })),
                }))}
              />
            </div>
          );
        }
        const r = await getAttemptResult(db, user, attemptId);
        if (!r || r.inProgress) notFound();
        return (
          <div className="flex max-w-4xl flex-col gap-6">
            <Link href={`/student/courses/${r.assessment.course.slug}#quizzes`} className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-brand-700 hover:underline">
              <ArrowLeft className="size-4" aria-hidden="true" />
              {r.assessment.course.title}
            </Link>
            <AttemptReview r={r} />
          </div>
        );
      }}
    </RolePortal>
  );
}
