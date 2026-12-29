import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ClipboardCheck, Eye, ListChecks, Paperclip, Users, Video } from "lucide-react";
import { RolePortal } from "@/components/layout/role-portal";
import { AddForm, DeleteForm, MoveButtons, RenameForm } from "@/components/teaching/outline-controls";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { db } from "@/lib/db";
import { MEDIUM_LABEL } from "@/modules/public/catalogue";
import { getCourseForStaff } from "@/modules/teaching/content";
import { formError, loadOr404, UUID_RE } from "@/modules/teaching/page-helpers";
import { TEACHING_ROLES } from "@/modules/teaching/roles";
import {
  createLessonAction,
  createSubjectAction,
  createTopicAction,
  deleteSubjectAction,
  deleteTopicAction,
  moveLessonAction,
  moveSubjectAction,
  moveTopicAction,
  renameSubjectAction,
  renameTopicAction,
} from "../../actions";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "Course outline" };

const lessonBadge = {
  PUBLISHED: { tone: "success", label: "Published" },
  DRAFT: { tone: "neutral", label: "Draft" },
  ARCHIVED: { tone: "warning", label: "Archived" },
} as const;

export default async function CourseOutlinePage({ params, searchParams }: PageProps<"/teacher/courses/[courseId]">) {
  const { courseId } = await params;
  if (!UUID_RE.test(courseId)) notFound();
  const error = formError((await searchParams).error);
  const back = `/teacher/courses/${courseId}`;
  return (
    <RolePortal roles={TEACHING_ROLES} navRole="TEACHER" path={back} navPath="/teacher" title="Course outline">
      {async (user) => {
        const course = await loadOr404(() => getCourseForStaff(db, user, courseId));
        return (
          <div className="flex flex-col gap-6">
            <Link href="/teacher" className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-brand-700 hover:underline">
              <ArrowLeft className="size-4" aria-hidden="true" />
              All courses
            </Link>
            <header className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap gap-2">
                  <Badge>{course.grade.name}</Badge>
                  <Badge tone="neutral">{MEDIUM_LABEL[course.medium]}</Badge>
                  <Badge tone={lessonBadge[course.status].tone}>Course {lessonBadge[course.status].label.toLowerCase()}</Badge>
                </div>
                <h2 className="text-2xl">{course.title}</h2>
              </div>
              <div className="flex flex-wrap gap-2">
                <ButtonLink href={`${back}/questions`} variant="secondary" size="sm">
                  <ListChecks aria-hidden="true" />
                  Question bank
                </ButtonLink>
                <ButtonLink href={`${back}/assessments`} variant="secondary" size="sm">
                  <ClipboardCheck aria-hidden="true" />
                  Quizzes
                </ButtonLink>
                <ButtonLink href={`${back}/live`} variant="secondary" size="sm">
                  <Video aria-hidden="true" />
                  Live classes
                </ButtonLink>
                <ButtonLink href={`${back}/students`} variant="secondary" size="sm">
                  <Users aria-hidden="true" />
                  Students and progress
                </ButtonLink>
              </div>
            </header>

            {error && <Alert tone="danger" title={error} />}
            {course.status !== "PUBLISHED" && (
              <Alert tone="info" title="Students can’t see this course yet">
                The course itself is still a {course.status === "DRAFT" ? "draft" : "archived course"}. You can build and publish
                lessons now; they become visible once an administrator publishes the course.
              </Alert>
            )}
            <p className="max-w-prose text-sm text-ink-600">
              A course is organised into subjects, then topics, then lessons. Only published lessons are shown to enrolled
              students. Lessons marked as a free preview can also be opened by students who haven’t joined.
            </p>

            {course.subjects.length === 0 && (
              <p className="rounded-[var(--radius-card)] border border-dashed border-ink-300 bg-white p-6 text-ink-600">
                This course has no subjects yet. Add the first one below, for example “Algebra” or “Geometry”.
              </p>
            )}

            {course.subjects.map((s, si) => {
              const subjectEmpty = s.topics.length === 0;
              return (
                <section key={s.id} aria-label={s.title} className="rounded-[var(--radius-card)] border border-ink-200 bg-white">
                  <div className="flex items-center gap-2 border-b border-ink-100 px-4 py-3">
                    <h3 className="flex-1 text-lg">{s.title}</h3>
                    <RenameForm id={s.id} back={back} action={renameSubjectAction} title={s.title} label={`subject ${s.title}`} />
                    <MoveButtons id={s.id} back={back} action={moveSubjectAction} label={`subject ${s.title}`} isFirst={si === 0} isLast={si === course.subjects.length - 1} />
                    {subjectEmpty && (
                      <DeleteForm id={s.id} back={back} action={deleteSubjectAction} label={`subject ${s.title}`} message={`Delete the subject “${s.title}”?`} />
                    )}
                  </div>

                  <div className="flex flex-col divide-y divide-ink-100">
                    {s.topics.map((t, ti) => (
                      <div key={t.id} className="flex flex-col gap-2 px-4 py-3">
                        <div className="flex items-center gap-2">
                          <h4 className="flex-1 font-semibold text-ink-800">{t.title}</h4>
                          <RenameForm id={t.id} back={back} action={renameTopicAction} title={t.title} label={`topic ${t.title}`} />
                          <MoveButtons id={t.id} back={back} action={moveTopicAction} label={`topic ${t.title}`} isFirst={ti === 0} isLast={ti === s.topics.length - 1} />
                          {t.lessons.length === 0 && (
                            <DeleteForm id={t.id} back={back} action={deleteTopicAction} label={`topic ${t.title}`} message={`Delete the topic “${t.title}”?`} />
                          )}
                        </div>
                        {t.lessons.length > 0 && (
                          <ul className="flex flex-col gap-1">
                            {t.lessons.map((l, li) => (
                              <li key={l.id} className="flex items-center gap-2 rounded-lg px-2 py-1 hover:bg-ink-50">
                                <Link href={`/teacher/lessons/${l.id}`} className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 py-1 font-medium text-ink-800 hover:text-brand-700">
                                  <span className="min-w-[10rem] flex-1">{l.title}</span>
                                  {l._count.resources > 0 && (
                                    <span className="inline-flex items-center gap-1 text-xs text-ink-500" title="Videos, files and links">
                                      <Paperclip className="size-3.5" aria-hidden="true" />
                                      {l._count.resources}
                                      <span className="sr-only">resources</span>
                                    </span>
                                  )}
                                  {l.isPreview && (
                                    <Badge tone="accent">
                                      <Eye className="size-3" aria-hidden="true" />
                                      Preview
                                    </Badge>
                                  )}
                                  <Badge tone={lessonBadge[l.status].tone}>{lessonBadge[l.status].label}</Badge>
                                </Link>
                                <MoveButtons id={l.id} back={back} action={moveLessonAction} label={`lesson ${l.title}`} isFirst={li === 0} isLast={li === t.lessons.length - 1} />
                              </li>
                            ))}
                          </ul>
                        )}
                        <AddForm action={createLessonAction} back={back} hidden={{ topicId: t.id }} placeholder="New lesson title" button="Add lesson" label={`New lesson in ${t.title}`} />
                      </div>
                    ))}
                    <div className="bg-ink-50/60 px-4 py-3">
                      <AddForm action={createTopicAction} back={back} hidden={{ subjectId: s.id }} placeholder="New topic, e.g. Fractions" button="Add topic" label={`New topic in ${s.title}`} />
                    </div>
                  </div>
                </section>
              );
            })}

            <div className="flex flex-col gap-2">
              <h3 className="text-base">Add a subject</h3>
              <AddForm action={createSubjectAction} back={back} hidden={{ courseId: course.id }} placeholder="Subject name, e.g. Algebra" button="Add subject" label="New subject name" />
            </div>
          </div>
        );
      }}
    </RolePortal>
  );
}
