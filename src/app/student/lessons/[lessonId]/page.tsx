import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Bookmark, CheckCircle2, ExternalLink, FileText, ImageIcon, Lock } from "lucide-react";
import { RolePortal } from "@/components/layout/role-portal";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { RichText } from "@/components/ui/rich-text";
import { ForbiddenError } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { formatBytes } from "@/lib/format";
import { isStorageConfigured } from "@/lib/storage";
import { getStudentLesson, NotFoundError, recordLessonView } from "@/modules/learning/lessons";
import { setBookmarkAction, setLessonCompletedAction } from "../../actions";
import { getT } from "@/i18n/server";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "Lesson" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function LessonPage({ params }: PageProps<"/student/lessons/[lessonId]">) {
  const { lessonId } = await params;
  if (!UUID.test(lessonId)) notFound();
  return (
    <RolePortal roles={["STUDENT"]} navRole="STUDENT" path={`/student/lessons/${lessonId}`} navPath="/student/courses" title="Lesson">
      {async (user) => {
  const { t } = await getT();
        let lesson;
        try {
          lesson = await getStudentLesson(db, user, lessonId);
        } catch (e) {
          if (e instanceof NotFoundError) notFound();
          if (e instanceof ForbiddenError) {
            return (
              <EmptyState
                icon={Lock}
                title={t("This lesson is for enrolled students")}
                description={t("Join the course, or wait for the academy to approve your place, to open this lesson.")}
                action={<ButtonLink href="/student/courses" size="sm">{t("My courses")}</ButtonLink>}
              />
            );
          }
          throw e;
        }
        await recordLessonView(db, user, lessonId);
        const storage = isStorageConfigured();
        const completed = lesson.status === "COMPLETED";

        return (
          <article className="flex flex-col gap-6">
            <nav aria-label={t("Breadcrumb")} className="text-sm text-ink-600">
              <Link href={`/student/courses/${lesson.course.slug}`} className="font-semibold text-brand-700 hover:underline">
                {lesson.course.title}
              </Link>
              <span aria-hidden="true"> / </span>
              {lesson.subjectTitle}
              <span aria-hidden="true"> / </span>
              {lesson.topicTitle}
            </nav>

            <header className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex flex-col gap-1">
                <p className="text-sm text-ink-500">
                  {t("Lesson {n} of {total}", { n: lesson.position, total: lesson.count })}
                </p>
                <h2 className="text-2xl">{lesson.title}</h2>
                {lesson.isPreview && <Badge tone="success" className="self-start">{t("Free preview")}</Badge>}
              </div>
              <form action={setBookmarkAction}>
                <input type="hidden" name="lessonId" value={lesson.id} />
                <input type="hidden" name="on" value={lesson.bookmarked ? "0" : "1"} />
                <Button type="submit" variant={lesson.bookmarked ? "subtle" : "ghost"} size="sm" aria-pressed={lesson.bookmarked}>
                  <Bookmark className={lesson.bookmarked ? "fill-current" : undefined} aria-hidden="true" />
                  {lesson.bookmarked ? t("Bookmarked") : t("Bookmark")}
                </Button>
              </form>
            </header>

            {lesson.videos.map((v) => (
              <figure key={v.id} className="flex flex-col gap-2">
                <div className="aspect-video overflow-hidden rounded-[var(--radius-card)] bg-ink-900">
                  <iframe
                    src={v.embedUrl}
                    title={v.title}
                    className="size-full"
                    allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                    allowFullScreen
                    referrerPolicy="strict-origin-when-cross-origin"
                    loading="lazy"
                  />
                </div>
                <figcaption className="text-sm text-ink-600">{v.title}</figcaption>
              </figure>
            ))}

            {lesson.description ? (
              <div className="rounded-[var(--radius-card)] border border-ink-200 bg-white p-5 sm:p-6">
                <RichText source={lesson.description} />
              </div>
            ) : (
              lesson.videos.length === 0 &&
              lesson.files.length === 0 && <p className="text-ink-600">{t("This lesson has no written notes yet.")}</p>
            )}

            {storage && lesson.files.length > 0 && (
              <section aria-labelledby="files" className="flex flex-col gap-2">
                <h3 id="files" className="font-bold">{t("Notes and worksheets")}</h3>
                <ul className="flex flex-col gap-2">
                  {lesson.files.map((f) => (
                    <li key={f.id}>
                      <a
                        href={`/api/files/${f.fileId}`}
                        target="_blank"
                        rel="noopener"
                        className="inline-flex items-center gap-2 rounded-lg border border-ink-200 bg-white px-3 py-2 text-ink-800 hover:border-brand-300"
                      >
                        {f.type === "IMAGE" ? <ImageIcon className="size-4 text-brand-600" aria-hidden="true" /> : <FileText className="size-4 text-brand-600" aria-hidden="true" />}
                        <span className="font-medium">{f.title}</span>
                        <span className="text-xs text-ink-500">{formatBytes(f.sizeBytes)}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {lesson.links.length > 0 && (
              <section aria-labelledby="links" className="flex flex-col gap-2">
                <h3 id="links" className="font-bold">{t("Links")}</h3>
                <ul className="flex flex-col gap-1.5">
                  {lesson.links.map((l) => (
                    <li key={l.id}>
                      <a href={l.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1.5 text-brand-700 hover:underline">
                        {l.title}
                        <ExternalLink className="size-3.5" aria-hidden="true" />
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <footer className="flex flex-col gap-4 border-t border-ink-200 pt-5 sm:flex-row sm:items-center sm:justify-between">
              <form action={setLessonCompletedAction} className="flex flex-wrap items-center gap-3">
                <input type="hidden" name="lessonId" value={lesson.id} />
                <input type="hidden" name="completed" value={completed ? "0" : "1"} />
                {!completed && lesson.next && <input type="hidden" name="next" value={lesson.next.id} />}
                {completed ? (
                  <>
                    <span className="inline-flex items-center gap-2 font-semibold text-success-700">
                      <CheckCircle2 className="size-5" aria-hidden="true" />
                      {t("Completed")}
                    </span>
                    <Button type="submit" variant="ghost" size="sm">{t("Mark as not done")}</Button>
                  </>
                ) : (
                  <Button type="submit" className="h-auto min-h-11 max-w-full py-2 whitespace-normal">
                    <CheckCircle2 aria-hidden="true" />
                    {lesson.next ? t("Mark complete and continue") : t("Mark complete")}
                  </Button>
                )}
              </form>
              <div className="flex gap-2">
                {lesson.previous && (
                  <ButtonLink href={`/student/lessons/${lesson.previous.id}`} variant="secondary" size="sm">
                    <ArrowLeft aria-hidden="true" />
                    {t("Previous")}
                  </ButtonLink>
                )}
                {lesson.next && (
                  <ButtonLink href={`/student/lessons/${lesson.next.id}`} variant="secondary" size="sm">
                    {t("Next")}
                    <ArrowRight aria-hidden="true" />
                  </ButtonLink>
                )}
              </div>
            </footer>
          </article>
        );
      }}
    </RolePortal>
  );
}
