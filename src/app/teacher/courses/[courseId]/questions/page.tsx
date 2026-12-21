import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ListChecks, Plus } from "lucide-react";
import { AssessmentFlash } from "@/components/assessments/flash";
import { RolePortal } from "@/components/layout/role-portal";
import { PendingButton } from "@/components/admin/pending-button";
import { ConfirmButton } from "@/components/teaching/confirm-button";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Select, Textarea } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { db } from "@/lib/db";
import { DIFFICULTY_LABEL, marksLabel, QUESTION_TYPE_SHORT, snippet, STATUS_BADGE } from "@/modules/assessments/labels";
import { aiEnabled, MAX_PER_REQUEST } from "@/modules/assessments/ai-generate";
import { listCourseTopics, listQuestions } from "@/modules/assessments/questions";
import { getCourseForStaff } from "@/modules/teaching/content";
import { loadOr404, UUID_RE } from "@/modules/teaching/page-helpers";
import { TEACHING_ROLES } from "@/modules/teaching/roles";
import { deleteQuestionAction, generateQuestionsAction, duplicateQuestionAction, setQuestionStatusAction } from "../../../assessment-actions";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

/** AI generation can take a minute. */
export const maxDuration = 120;

export const metadata: Metadata = { title: "Question bank" };

export default async function QuestionBankPage({ params, searchParams }: PageProps<"/teacher/courses/[courseId]/questions">) {
  const { courseId } = await params;
  if (!UUID_RE.test(courseId)) notFound();
  const sp = await searchParams;
  const topicId = typeof sp.topic === "string" && UUID_RE.test(sp.topic) ? sp.topic : undefined;
  const status = sp.status === "ARCHIVED" || sp.status === "DRAFT" || sp.status === "PUBLISHED" ? sp.status : undefined;
  const back = `/teacher/courses/${courseId}/questions`;
  return (
    <RolePortal roles={TEACHING_ROLES} navRole="TEACHER" path={back} navPath="/teacher" title="Question bank">
      {async (user) => {
        const course = await loadOr404(() => getCourseForStaff(db, user, courseId));
        const [topics, questions] = await Promise.all([listCourseTopics(db, user, courseId), listQuestions(db, user, courseId, { topicId, status })]);
        return (
          <div className="flex flex-col gap-6">
            <Link href={`/teacher/courses/${courseId}`} className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-brand-700 hover:underline">
              <ArrowLeft className="size-4" aria-hidden="true" />
              {course.title}
            </Link>
            <header className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-2xl">Question bank</h2>
                <p className="text-ink-600">Questions for this course’s quizzes, marked automatically.</p>
              </div>
              {topics.length > 0 && (
                <ButtonLink href={`${back}/new`} size="sm">
                  <Plus aria-hidden="true" />
                  New question
                </ButtonLink>
              )}
            </header>
            <AssessmentFlash ok={sp.ok} error={sp.error} />
            {sp.ok === "ai-generated" && (
              <Alert
                tone="success"
                title={`${Number(sp.saved) || 0} draft question${Number(sp.saved) === 1 ? "" : "s"} added${Number(sp.rejected) > 0 ? `; ${Number(sp.rejected)} thrown away because their answer key did not check out` : ""}.`}
              >
                Read each one, fix anything wrong, then press Publish. Students see nothing until you do.
              </Alert>
            )}

            {topics.length > 0 && aiEnabled() && (
              <details className="rounded-[var(--radius-card)] border border-ink-200 bg-white p-4">
                <summary className="cursor-pointer font-semibold text-ink-900">Write draft questions with AI</summary>
                <form action={generateQuestionsAction} className="mt-4 grid gap-3 sm:grid-cols-3">
                  <input type="hidden" name="courseId" value={courseId} />
                  <label className="flex flex-col gap-1 text-sm font-semibold text-ink-800 sm:col-span-3">
                    Topic
                    <Select name="topicId" required defaultValue={topicId ?? ""}>
                      <option value="" disabled>
                        Choose a topic
                      </option>
                      {topics.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.subject.title}: {t.title}
                        </option>
                      ))}
                    </Select>
                  </label>
                  <label className="flex flex-col gap-1 text-sm font-semibold text-ink-800">
                    How many
                    <Select name="count" defaultValue="5">
                      {Array.from({ length: MAX_PER_REQUEST }, (_, i) => i + 1).map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </Select>
                  </label>
                  <label className="flex flex-col gap-1 text-sm font-semibold text-ink-800">
                    Difficulty
                    <Select name="difficulty" defaultValue="MIXED">
                      <option value="MIXED">Mixed</option>
                      <option value="EASY">Easy</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="HARD">Hard</option>
                      <option value="CHALLENGE">Challenge</option>
                    </Select>
                  </label>
                  <label className="flex flex-col gap-1 text-sm font-semibold text-ink-800 sm:col-span-3">
                    Notes for the AI (optional)
                    <Textarea name="focus" rows={2} maxLength={600} placeholder="For example: word problems about bus fares, no decimals" />
                  </label>
                  <div className="sm:col-span-3">
                    <PendingButton pendingText="Writing questions… this can take a minute" size="sm">
                      Write draft questions
                    </PendingButton>
                    <p className="mt-2 text-sm text-ink-600">
                      Questions are saved as drafts. The AI can make mistakes, so check every answer before you publish. In Sinhala courses, have a Sinhala-speaking teacher read them.
                    </p>
                  </div>
                </form>
              </details>
            )}

            {topics.length === 0 ? (
              <EmptyState icon={ListChecks} title="Add a topic first" description="Questions belong to a topic. Add subjects and topics on the course outline, then come back." />
            ) : (
              <>
                <form method="get" className="flex flex-wrap items-end gap-3">
                  <label className="flex flex-col gap-1 text-sm font-semibold text-ink-800">
                    Topic
                    <Select name="topic" defaultValue={topicId ?? ""} className="min-w-56">
                      <option value="">All topics</option>
                      {topics.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.subject.title}: {t.title}
                        </option>
                      ))}
                    </Select>
                  </label>
                  <label className="flex flex-col gap-1 text-sm font-semibold text-ink-800">
                    Status
                    <Select name="status" defaultValue={status ?? ""}>
                      <option value="">Draft and published</option>
                      <option value="PUBLISHED">Published</option>
                      <option value="DRAFT">Draft</option>
                      <option value="ARCHIVED">Archived</option>
                    </Select>
                  </label>
                  <Button type="submit" variant="secondary" size="sm">
                    Show
                  </Button>
                </form>

                {questions.length === 0 ? (
                  <EmptyState icon={ListChecks} title="No questions here yet" description="Write the first one: multiple choice, true or false, a number, or a maths expression." />
                ) : (
                  <ul className="flex flex-col gap-3">
                    {questions.map((q) => {
                      const used = q._count.served > 0;
                      return (
                        <li key={q.id} className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-ink-200 bg-white p-4 sm:flex-row sm:items-start">
                          <div className="flex flex-1 flex-col gap-2">
                            <Link href={`/teacher/questions/${q.id}`} className="font-semibold text-ink-900 hover:text-brand-700">
                              {snippet(q.stem)}
                            </Link>
                            <div className="flex flex-wrap gap-2 text-xs">
                              <Badge tone={STATUS_BADGE[q.status].tone}>{STATUS_BADGE[q.status].label}</Badge>
                              <Badge tone="neutral">{QUESTION_TYPE_SHORT[q.type]}</Badge>
                              <Badge tone="neutral">{DIFFICULTY_LABEL[q.difficulty]}</Badge>
                              <span className="text-ink-600">
                                {q.topic.title} · {marksLabel(Number(q.marks))} · in {q._count.assessments} quiz{q._count.assessments === 1 ? "" : "zes"}
                                {used && ` · answered ${q._count.served} time${q._count.served === 1 ? "" : "s"}`}
                              </span>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {q.status !== "PUBLISHED" && (
                              <form action={setQuestionStatusAction}>
                                <input type="hidden" name="id" value={q.id} />
                                <input type="hidden" name="status" value="PUBLISHED" />
                                <input type="hidden" name="back" value={back} />
                                <Button type="submit" size="sm" variant="secondary">
                                  Publish
                                </Button>
                              </form>
                            )}
                            <form action={duplicateQuestionAction}>
                              <input type="hidden" name="id" value={q.id} />
                              <input type="hidden" name="back" value={back} />
                              <Button type="submit" size="sm" variant="ghost">
                                Copy
                              </Button>
                            </form>
                            {q.status !== "ARCHIVED" && (
                              <form action={setQuestionStatusAction}>
                                <input type="hidden" name="id" value={q.id} />
                                <input type="hidden" name="status" value="ARCHIVED" />
                                <input type="hidden" name="back" value={back} />
                                <Button type="submit" size="sm" variant="ghost">
                                  Archive
                                </Button>
                              </form>
                            )}
                            {q._count.assessments === 0 && !used && (
                              <form action={deleteQuestionAction}>
                                <input type="hidden" name="id" value={q.id} />
                                <input type="hidden" name="back" value={back} />
                                <ConfirmButton message="Delete this question?" size="sm" variant="ghost">
                                  Delete
                                </ConfirmButton>
                              </form>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </>
            )}
          </div>
        );
      }}
    </RolePortal>
  );
}
