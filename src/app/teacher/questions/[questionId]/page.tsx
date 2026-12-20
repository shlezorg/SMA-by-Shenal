import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AssessmentFlash } from "@/components/assessments/flash";
import { QuestionForm, type QuestionFormValues } from "@/components/assessments/question-form";
import { RolePortal } from "@/components/layout/role-portal";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { RichText } from "@/components/ui/rich-text";
import { ForbiddenError } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { AssessmentNotFoundError } from "@/modules/assessments/errors";
import { getQuestionForEdit, listCourseTopics } from "@/modules/assessments/questions";
import { UUID_RE } from "@/modules/teaching/page-helpers";
import { TEACHING_ROLES } from "@/modules/teaching/roles";
import { duplicateQuestionAction } from "../../assessment-actions";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "Edit question" };

export default async function EditQuestionPage({ params, searchParams }: PageProps<"/teacher/questions/[questionId]">) {
  const { questionId } = await params;
  if (!UUID_RE.test(questionId)) notFound();
  const sp = await searchParams;
  return (
    <RolePortal roles={TEACHING_ROLES} navRole="TEACHER" path={`/teacher/questions/${questionId}`} navPath="/teacher" title="Edit question">
      {async (user) => {
        const q = await getQuestionForEdit(db, user, questionId).catch((e) => {
          if (e instanceof AssessmentNotFoundError || e instanceof ForbiddenError) notFound();
          throw e;
        });
        const topics = await listCourseTopics(db, user, q.courseId);
        const spec = (q.answerSpec ?? {}) as { display?: string; value?: number; tolerance?: number; expression?: string };
        const values: QuestionFormValues = {
          id: q.id,
          type: q.type as QuestionFormValues["type"],
          topicId: q.topicId,
          stem: q.stem,
          explanation: q.explanation ?? "",
          difficulty: q.difficulty,
          marks: String(Number(q.marks)),
          options: q.type === "TRUE_FALSE" ? [] : q.options.map((o) => ({ content: o.content, isCorrect: o.isCorrect })),
          trueFalseAnswer: q.type === "TRUE_FALSE" ? (q.options.find((o) => o.isCorrect)?.content === "True" ? "true" : "false") : "",
          numericAnswer: spec.display ?? (spec.value !== undefined ? String(spec.value) : ""),
          tolerance: String(spec.tolerance ?? 0),
          expressionAnswer: spec.expression ?? "",
        };
        return (
          <div className="flex max-w-5xl flex-col gap-6">
            <Link href={`/teacher/courses/${q.courseId}/questions`} className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-brand-700 hover:underline">
              <ArrowLeft className="size-4" aria-hidden="true" />
              Question bank
            </Link>
            <AssessmentFlash ok={sp.ok} error={sp.error} />
            {q.locked ? (
              <>
                <Alert tone="info" title="Students have answered this question, so it can’t be changed">
                  Past results depend on it. Make a copy to write a new version; the copy starts as a draft.
                </Alert>
                <div className="rounded-[var(--radius-card)] border border-ink-200 bg-white p-5">
                  <RichText source={q.stem} />
                </div>
                <form action={duplicateQuestionAction}>
                  <input type="hidden" name="id" value={q.id} />
                  <input type="hidden" name="back" value={`/teacher/questions/${q.id}`} />
                  <Button type="submit">Make a copy to edit</Button>
                </form>
              </>
            ) : (
              <QuestionForm courseId={q.courseId} topics={topics} values={values} />
            )}
          </div>
        );
      }}
    </RolePortal>
  );
}
