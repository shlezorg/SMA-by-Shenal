import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Bookmark, Clock } from "lucide-react";
import { LessonStatusIcon } from "@/components/learning/lesson-status-icon";
import { RolePortal } from "@/components/layout/role-portal";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { db } from "@/lib/db";
import { listCourseAssessmentsForStudent } from "@/modules/assessments/attempts";
import { KIND_LABEL } from "@/modules/assessments/labels";
import { getStudentCourse, NotFoundError } from "@/modules/learning/lessons";
import { MEDIUM_LABEL } from "@/modules/public/catalogue";
import { joinCourseAction } from "../../actions";
import { startQuizAction } from "../../quiz-actions";

const dateFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Colombo" });

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "Course" };

export default async function StudentCoursePage({ params, searchParams }: PageProps<"/student/courses/[slug]">) {
  const { slug } = await params;
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) notFound();
  const sp = await searchParams;
  return (
    <RolePortal roles={["STUDENT"]} navRole="STUDENT" path={`/student/courses/${slug}`} navPath="/student/courses" title="Course">
      {async (user) => {
        let course;
        try {
          course = await getStudentCourse(db, user, slug);
        } catch (e) {
          if (e instanceof NotFoundError) notFound();
          throw e;
        }
        const quizzes = course.enrolled ? await listCourseAssessmentsForStudent(db, user, course.id) : [];
        return (
          <div className="flex flex-col gap-6">
            {sp.joined && <Alert tone="success" title="You’re in. Start with the first lesson below." />}
            {sp.requested && (
              <Alert tone="info" title="Request sent">
                The academy will confirm your place in this course. You’ll get a notification when it’s approved.
              </Alert>
            )}
            {sp.unavailable && <Alert tone="warning" title="This course can’t be joined right now. Please contact the academy." />}

            <header className="flex flex-col gap-3">
              <div className="flex flex-wrap gap-2">
                <Badge>{course.grade.name}</Badge>
                <Badge tone="neutral">{MEDIUM_LABEL[course.medium]}</Badge>
                {course.isFree && <Badge tone="success">Free</Badge>}
              </div>
              <h2 className="text-2xl">{course.title}</h2>
              {course.summary && <p className="max-w-2xl text-ink-600">{course.summary}</p>}
              {course.enrolled ? (
                <div className="flex max-w-xl flex-col gap-4">
                  <Progress value={course.percent} label={`${course.completedLessons} of ${course.totalLessons} lessons complete`} />
                  {course.nextLessonId && (
                    <ButtonLink href={`/student/lessons/${course.nextLessonId}`} className="self-start">
                      {course.completedLessons === 0 ? "Start the first lesson" : "Continue"}
                      <ArrowRight aria-hidden="true" />
                    </ButtonLink>
                  )}
                </div>
              ) : course.enrolmentStatus === "PENDING" ? (
                <Badge tone="warning" className="self-start">
                  <Clock className="size-3.5" aria-hidden="true" />
                  Waiting for the academy to approve your place
                </Badge>
              ) : course.enrolmentStatus === "SUSPENDED" ? (
                <Alert tone="warning" title="Your access to this course is paused. Please contact the academy." />
              ) : (
                <form action={joinCourseAction} className="flex flex-wrap items-center gap-3">
                  <input type="hidden" name="courseId" value={course.id} />
                  <input type="hidden" name="slug" value={course.slug} />
                  <Button type="submit">{course.isFree ? "Join this free course" : "Request to join"}</Button>
                  {!course.isFree && (
                    <p className="text-sm text-ink-600">The academy confirms paid courses after your fee is arranged.</p>
                  )}
                </form>
              )}
            </header>

            {course.enrolled && (
              <section id="quizzes" aria-labelledby="quizzes-title" className="flex flex-col gap-4">
                <h3 id="quizzes-title" className="text-lg">Quizzes</h3>
                {typeof sp.quizError === "string" && <Alert tone="warning" title={sp.quizError.slice(0, 200)} />}
                {quizzes.length === 0 ? (
                  <p className="text-ink-600">No quizzes have been set for this course yet.</p>
                ) : (
                  <ul className="flex flex-col gap-3">
                    {quizzes.map((q) => (
                      <li key={q.id} className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-ink-200 bg-white p-4 sm:flex-row sm:items-center">
                        <div className="flex flex-1 flex-col gap-1">
                          <p className="font-bold text-ink-900">
                            {q.title} <span className="text-sm font-normal text-ink-600">· {KIND_LABEL[q.type]}</span>
                          </p>
                          <p className="text-sm text-ink-600">
                            {q._count.questions} question{q._count.questions === 1 ? "" : "s"}
                            {q.timeLimitSec ? ` · ${Math.round(q.timeLimitSec / 60)} minutes` : " · no time limit"}
                            {q.window === "not-open" && q.opensAt && ` · opens ${dateFmt.format(q.opensAt)}`}
                            {q.window === "open" && q.closesAt && ` · closes ${dateFmt.format(q.closesAt)}`}
                            {q.window === "closed" && " · closed"}
                            {` · attempt${q.maxAttempts === 1 ? "" : "s"} used: ${q.attemptsUsed} of ${q.maxAttempts}`}
                            {q.best !== null && ` · best ${Math.round(q.best)}%`}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {q.lastAttemptId && (
                            <ButtonLink href={`/student/attempts/${q.lastAttemptId}`} variant="ghost" size="sm">
                              See result
                            </ButtonLink>
                          )}
                          {q.inProgressId ? (
                            <ButtonLink href={`/student/attempts/${q.inProgressId}`} size="sm">
                              Continue
                            </ButtonLink>
                          ) : q.canStart ? (
                            <form action={startQuizAction}>
                              <input type="hidden" name="assessmentId" value={q.id} />
                              <input type="hidden" name="slug" value={course.slug} />
                              <Button type="submit" size="sm">
                                {q.attemptsUsed === 0 ? "Start" : "Try again"}
                              </Button>
                            </form>
                          ) : null}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            <section aria-labelledby="outline" className="flex flex-col gap-4">
              <h3 id="outline" className="text-lg">Lessons</h3>
              {course.subjects.length === 0 || course.totalLessons === 0 ? (
                <p className="text-ink-600">Lessons for this course have not been published yet.</p>
              ) : (
                course.subjects.map((s) => (
                  <div key={s.id} className="rounded-[var(--radius-card)] border border-ink-200 bg-white">
                    <p className="border-b border-ink-100 px-5 py-3 font-bold text-ink-900">{s.title}</p>
                    {s.topics.map((t) => (
                      <div key={t.id} className="border-b border-ink-100 px-5 py-3 last:border-b-0">
                        <p className="mb-2 text-sm font-semibold text-ink-700">{t.title}</p>
                        <ul className="flex flex-col gap-1">
                          {t.lessons.map((l) => (
                            <li key={l.id}>
                              {l.canOpen ? (
                                <Link
                                  href={`/student/lessons/${l.id}`}
                                  className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-ink-800 hover:bg-brand-50"
                                >
                                  <LessonStatusIcon status={l.status} />
                                  <span className="flex-1">{l.title}</span>
                                  {l.bookmarked && <Bookmark className="size-4 fill-brand-600 text-brand-600" aria-label="Bookmarked" />}
                                  {l.isPreview && !course.enrolled && <Badge tone="success">Free preview</Badge>}
                                </Link>
                              ) : (
                                <span className="flex items-center gap-2.5 px-2 py-1.5 text-ink-500">
                                  <LessonStatusIcon status={l.status} locked />
                                  <span className="flex-1">{l.title}</span>
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                ))
              )}
            </section>
          </div>
        );
      }}
    </RolePortal>
  );
}
