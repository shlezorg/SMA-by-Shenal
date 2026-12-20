import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AssessmentFlash } from "@/components/assessments/flash";
import { AssessmentForm } from "@/components/assessments/assessment-form";
import { RolePortal } from "@/components/layout/role-portal";
import { ConfirmButton } from "@/components/teaching/confirm-button";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { ForbiddenError } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { assessmentResults, getAssessmentForStaff } from "@/modules/assessments/assessments";
import { AssessmentNotFoundError } from "@/modules/assessments/errors";
import { DIFFICULTY_LABEL, KIND_LABEL, marksLabel, QUESTION_TYPE_SHORT, snippet, STATUS_BADGE } from "@/modules/assessments/labels";
import { listCourseTopics, listQuestions } from "@/modules/assessments/questions";
import { toColomboLocal } from "@/modules/assessments/time";
import { UUID_RE } from "@/modules/teaching/page-helpers";
import { TEACHING_ROLES } from "@/modules/teaching/roles";
import { deleteAssessmentAction, setAssessmentQuestionsAction, setAssessmentStatusAction } from "../../assessment-actions";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "Quiz" };

const dateFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Colombo" });
const pct = (n: unknown) => `${Math.round(Number(n))}%`;

export default async function QuizPage({ params, searchParams }: PageProps<"/teacher/assessments/[assessmentId]">) {
  const { assessmentId } = await params;
  if (!UUID_RE.test(assessmentId)) notFound();
  const sp = await searchParams;
  const back = `/teacher/assessments/${assessmentId}`;
  return (
    <RolePortal roles={TEACHING_ROLES} navRole="TEACHER" path={back} navPath="/teacher" title="Quiz">
      {async (user) => {
        const a = await getAssessmentForStaff(db, user, assessmentId).catch((e) => {
          if (e instanceof AssessmentNotFoundError || e instanceof ForbiddenError) notFound();
          throw e;
        });
        const courseId = a.course.id;
        const [topics, bank, results] = await Promise.all([
          listCourseTopics(db, user, courseId),
          listQuestions(db, user, courseId, { status: "PUBLISHED" }),
          assessmentResults(db, user, assessmentId),
        ]);
        const started = a._count.attempts > 0;
        const chosen = new Set(a.questions.map((q) => q.question.id));
        const totalMarks = a.questions.reduce((n, q) => n + Number(q.question.marks), 0);
        const status = (to: "DRAFT" | "PUBLISHED" | "ARCHIVED", label: string, variant: "primary" | "secondary" | "ghost") => (
          <form action={setAssessmentStatusAction}>
            <input type="hidden" name="id" value={a.id} />
            <input type="hidden" name="status" value={to} />
            <input type="hidden" name="back" value={back} />
            <Button type="submit" size="sm" variant={variant}>
              {label}
            </Button>
          </form>
        );
        return (
          <div className="flex flex-col gap-6">
            <Link href={`/teacher/courses/${courseId}/assessments`} className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-brand-700 hover:underline">
              <ArrowLeft className="size-4" aria-hidden="true" />
              Quizzes: {a.course.title}
            </Link>
            <header className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap gap-2">
                  <Badge tone={STATUS_BADGE[a.status].tone}>{STATUS_BADGE[a.status].label}</Badge>
                  <Badge tone="neutral">{KIND_LABEL[a.type]}</Badge>
                </div>
                <h2 className="text-2xl">{a.title}</h2>
                <p className="text-ink-600">
                  {a.questions.length} question{a.questions.length === 1 ? "" : "s"} · {marksLabel(totalMarks)} · {a._count.attempts} attempt{a._count.attempts === 1 ? "" : "s"}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {a.status !== "PUBLISHED" && status("PUBLISHED", "Publish", "primary")}
                {a.status === "PUBLISHED" && status("DRAFT", "Move to draft", "secondary")}
                {a.status !== "ARCHIVED" && status("ARCHIVED", "Archive", "ghost")}
                {!started && (
                  <form action={deleteAssessmentAction}>
                    <input type="hidden" name="id" value={a.id} />
                    <input type="hidden" name="courseId" value={courseId} />
                    <input type="hidden" name="back" value={back} />
                    <ConfirmButton message="Delete this quiz?" size="sm" variant="ghost">
                      Delete
                    </ConfirmButton>
                  </form>
                )}
              </div>
            </header>
            <AssessmentFlash ok={sp.ok} error={sp.error} />

            <Card>
              <CardHeader>
                <CardTitle>Questions</CardTitle>
              </CardHeader>
              <CardBody className="flex flex-col gap-4">
                {started ? (
                  <>
                    <Alert tone="info" title="Students have started this quiz, so its questions are fixed." />
                    <ol className="flex list-decimal flex-col gap-2 pl-5">
                      {a.questions.map(({ question: q }) => (
                        <li key={q.id}>
                          <Link href={`/teacher/questions/${q.id}`} className="font-medium text-ink-900 hover:text-brand-700">
                            {snippet(q.stem)}
                          </Link>{" "}
                          <span className="text-sm text-ink-600">({marksLabel(Number(q.marks))})</span>
                        </li>
                      ))}
                    </ol>
                  </>
                ) : bank.length === 0 ? (
                  <p className="text-ink-600">
                    There are no published questions in this course yet.{" "}
                    <Link href={`/teacher/courses/${courseId}/questions/new`} className="font-semibold text-brand-700 hover:underline">
                      Write the first question
                    </Link>
                    .
                  </p>
                ) : (
                  <form action={setAssessmentQuestionsAction} className="flex flex-col gap-3">
                    <input type="hidden" name="id" value={a.id} />
                    <input type="hidden" name="back" value={back} />
                    <p className="text-sm text-ink-600">Tick the questions to include. Only published questions from the question bank are listed.</p>
                    <ul className="flex flex-col divide-y divide-ink-100 rounded-[var(--radius-control)] border border-ink-200">
                      {bank.map((q) => (
                        <li key={q.id}>
                          <label className="flex cursor-pointer items-start gap-3 p-3 hover:bg-ink-50">
                            <input type="checkbox" name="questionIds" value={q.id} defaultChecked={chosen.has(q.id)} className="mt-1 size-4 accent-brand-600" />
                            <span className="flex flex-1 flex-col gap-1">
                              <span className="font-medium text-ink-900">{snippet(q.stem)}</span>
                              <span className="text-xs text-ink-600">
                                {q.topic.title} · {QUESTION_TYPE_SHORT[q.type]} · {DIFFICULTY_LABEL[q.difficulty]} · {marksLabel(Number(q.marks))}
                              </span>
                            </span>
                          </label>
                        </li>
                      ))}
                    </ul>
                    <Button type="submit" variant="secondary" size="sm" className="self-start">
                      Save questions
                    </Button>
                  </form>
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Results</CardTitle>
              </CardHeader>
              <CardBody>
                {results.length === 0 ? (
                  <p className="text-ink-600">No student has taken this quiz yet.</p>
                ) : (
                  <ul className="flex flex-col divide-y divide-ink-100">
                    {results.map((r) => (
                      <li key={r.student.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:gap-4">
                        <span className="flex-1 font-semibold text-ink-900">
                          {r.student.name} <span className="font-mono text-xs font-normal text-ink-500">{r.student.studentProfile?.studentCode}</span>
                        </span>
                        <span className="text-sm text-ink-700">Best: {r.best === null ? "in progress" : pct(r.best)}</span>
                        <span className="flex flex-wrap gap-2 text-sm">
                          {r.attempts.map((at) => (
                            <Link key={at.id} href={`/teacher/attempts/${at.id}`} className="font-semibold text-brand-700 hover:underline">
                              Attempt {at.attemptNumber}: {at.percent === null ? "(in progress)" : `${pct(at.percent)}${at.submittedAt ? `, ${dateFmt.format(at.submittedAt)}` : ""}`}
                            </Link>
                          ))}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Settings</CardTitle>
              </CardHeader>
              <CardBody>
                <AssessmentForm
                  courseId={courseId}
                  topics={topics}
                  started={started}
                  values={{
                    id: a.id,
                    title: a.title,
                    instructions: a.instructions ?? "",
                    type: a.type,
                    topicId: a.topic?.id ?? "",
                    timeLimitMin: a.timeLimitSec ? String(a.timeLimitSec / 60) : "",
                    opensAt: toColomboLocal(a.opensAt),
                    closesAt: toColomboLocal(a.closesAt),
                    maxAttempts: String(a.maxAttempts),
                    passPercent: a.passPercent ? String(a.passPercent) : "",
                    answerRelease: a.answerRelease,
                    shuffleQuestions: a.shuffleQuestions,
                    shuffleOptions: a.shuffleOptions,
                  }}
                />
              </CardBody>
            </Card>
            <ButtonLink href={`/teacher/courses/${courseId}/questions`} variant="ghost" size="sm" className="self-start">
              Go to the question bank
            </ButtonLink>
          </div>
        );
      }}
    </RolePortal>
  );
}
