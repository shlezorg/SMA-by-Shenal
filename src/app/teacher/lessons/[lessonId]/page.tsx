import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, FileText, ImageIcon, Link2, PlayCircle } from "lucide-react";
import { RolePortal } from "@/components/layout/role-portal";
import { ConfirmButton } from "@/components/teaching/confirm-button";
import { FileUploader } from "@/components/teaching/file-uploader";
import { LessonEditor } from "@/components/teaching/lesson-editor";
import { DeleteForm, MoveButtons } from "@/components/teaching/outline-controls";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { db } from "@/lib/db";
import { formatBytes } from "@/lib/format";
import { isStorageConfigured } from "@/lib/storage";
import { getLessonForStaff } from "@/modules/teaching/content";
import { formError, loadOr404, UUID_RE } from "@/modules/teaching/page-helpers";
import { TEACHING_ROLES } from "@/modules/teaching/roles";
import { addLinkAction, addVideoAction, deleteLessonAction, deleteResourceAction, moveResourceAction, setLessonStatusAction } from "../../actions";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "Edit lesson" };

const statusBadge = {
  PUBLISHED: { tone: "success", label: "Published" },
  DRAFT: { tone: "neutral", label: "Draft" },
  ARCHIVED: { tone: "warning", label: "Archived" },
} as const;

function videoPageUrl(provider: string | null, id: string | null) {
  if (!id) return null;
  if (provider === "YOUTUBE") return `https://www.youtube.com/watch?v=${id}`;
  if (provider === "VIMEO") {
    const [vid, hash] = id.split(":");
    return `https://vimeo.com/${vid}${hash ? `/${hash}` : ""}`;
  }
  return null;
}

function StatusButton({ id, back, status, children, variant = "secondary" }: { id: string; back: string; status: string; children: React.ReactNode; variant?: "primary" | "secondary" | "ghost" }) {
  return (
    <form action={setLessonStatusAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="back" value={back} />
      <input type="hidden" name="status" value={status} />
      <Button type="submit" size="sm" variant={variant}>
        {children}
      </Button>
    </form>
  );
}

export default async function LessonEditPage({ params, searchParams }: PageProps<"/teacher/lessons/[lessonId]">) {
  const { lessonId } = await params;
  if (!UUID_RE.test(lessonId)) notFound();
  const error = formError((await searchParams).error);
  const back = `/teacher/lessons/${lessonId}`;
  return (
    <RolePortal roles={TEACHING_ROLES} navRole="TEACHER" path={back} navPath="/teacher" title="Edit lesson">
      {async (user) => {
        const lesson = await loadOr404(() => getLessonForStaff(db, user, lessonId));
        const course = lesson.topic.subject.course;
        const storage = isStorageConfigured();
        const canDelete = lesson.status === "DRAFT" && lesson._count.progress === 0;
        return (
          <div className="flex flex-col gap-6">
            <Link href={`/teacher/courses/${course.id}`} className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-brand-700 hover:underline">
              <ArrowLeft className="size-4" aria-hidden="true" />
              {course.title}
            </Link>

            <header className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex flex-col gap-1">
                <p className="text-sm text-ink-500">
                  {lesson.topic.subject.title} › {lesson.topic.title}
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <h2 className="text-2xl">{lesson.title}</h2>
                  <Badge tone={statusBadge[lesson.status].tone}>{statusBadge[lesson.status].label}</Badge>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {lesson.status !== "PUBLISHED" && (
                  <StatusButton id={lesson.id} back={back} status="PUBLISHED" variant="primary">
                    Publish lesson
                  </StatusButton>
                )}
                {lesson.status === "PUBLISHED" && (
                  <StatusButton id={lesson.id} back={back} status="DRAFT">
                    Move back to draft
                  </StatusButton>
                )}
                {lesson.status !== "ARCHIVED" && !canDelete && (
                  <StatusButton id={lesson.id} back={back} status="ARCHIVED" variant="ghost">
                    Archive
                  </StatusButton>
                )}
                {canDelete && (
                  <form action={deleteLessonAction}>
                    <input type="hidden" name="id" value={lesson.id} />
                    <input type="hidden" name="courseId" value={course.id} />
                    <input type="hidden" name="back" value={back} />
                    <ConfirmButton message={`Delete the lesson “${lesson.title}” and its files? This can’t be undone.`} size="sm" variant="ghost" className="text-danger-700 hover:bg-danger-50">
                      Delete lesson
                    </ConfirmButton>
                  </form>
                )}
              </div>
            </header>

            {error && <Alert tone="danger" title={error} />}
            {lesson.status === "PUBLISHED" && course.status !== "PUBLISHED" && (
              <Alert tone="info" title="This lesson is published, but the course is not yet, so students can’t see it." />
            )}
            {lesson.status === "ARCHIVED" && (
              <Alert tone="warning" title="Archived lessons are hidden from students. Their progress is kept." />
            )}

            <Card>
              <CardHeader>
                <CardTitle>Lesson details and notes</CardTitle>
              </CardHeader>
              <CardBody>
                <LessonEditor
                  lesson={{
                    id: lesson.id,
                    title: lesson.title,
                    description: lesson.description,
                    isPreview: lesson.isPreview,
                    durationMin: lesson.durationSec ? Math.round(lesson.durationSec / 60) : null,
                  }}
                />
              </CardBody>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Videos, files and links</CardTitle>
              </CardHeader>
              <CardBody className="flex flex-col gap-6">
                {lesson.resources.length === 0 ? (
                  <p className="text-ink-600">Nothing added yet. Students see these in the order listed.</p>
                ) : (
                  <ul className="flex flex-col divide-y divide-ink-100 rounded-[var(--radius-control)] border border-ink-200">
                    {lesson.resources.map((r, i) => {
                      const Icon = r.type === "VIDEO" ? PlayCircle : r.type === "LINK" ? Link2 : r.type === "IMAGE" ? ImageIcon : FileText;
                      const href = r.type === "VIDEO" ? videoPageUrl(r.videoProvider, r.videoId) : r.type === "LINK" ? r.url : r.file && storage ? `/api/files/${r.file.id}` : null;
                      const detail =
                        r.type === "VIDEO"
                          ? r.videoProvider === "YOUTUBE"
                            ? "YouTube video"
                            : "Vimeo video"
                          : r.type === "LINK"
                            ? r.url
                            : r.file
                              ? `${r.file.originalName} · ${formatBytes(r.file.sizeBytes)}`
                              : "File";
                      return (
                        <li key={r.id} className="flex items-center gap-3 px-3 py-2">
                          <Icon className="size-5 shrink-0 text-brand-600" aria-hidden="true" />
                          <div className="min-w-0 flex-1">
                            <p className="font-medium text-ink-900">{r.title}</p>
                            <p className="truncate text-sm text-ink-500">{detail}</p>
                          </div>
                          {href && (
                            <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex size-8 items-center justify-center rounded-[var(--radius-control)] text-ink-600 hover:bg-ink-100" aria-label={`Open ${r.title}`}>
                              <ExternalLink className="size-4" aria-hidden="true" />
                            </a>
                          )}
                          <MoveButtons id={r.id} back={back} action={moveResourceAction} label={r.title} isFirst={i === 0} isLast={i === lesson.resources.length - 1} />
                          <DeleteForm id={r.id} back={back} action={deleteResourceAction} label={r.title} message={`Remove “${r.title}” from this lesson?`} />
                        </li>
                      );
                    })}
                  </ul>
                )}

                <div className="grid gap-6 lg:grid-cols-2">
                  <form action={addVideoAction} className="flex flex-col gap-3">
                    <h4 className="font-semibold">Add a video</h4>
                    <input type="hidden" name="lessonId" value={lesson.id} />
                    <input type="hidden" name="back" value={back} />
                    <Field label="YouTube or Vimeo link" hint="Upload the video as unlisted, then paste its link here." required>
                      {(p) => <Input {...p} name="url" type="url" placeholder="https://youtu.be/…" />}
                    </Field>
                    <Field label="Title" hint="Optional. Defaults to “Lesson video”.">
                      {(p) => <Input {...p} name="title" maxLength={160} />}
                    </Field>
                    <Button type="submit" variant="secondary" size="sm" className="self-start">
                      Add video
                    </Button>
                  </form>
                  <form action={addLinkAction} className="flex flex-col gap-3">
                    <h4 className="font-semibold">Add a web link</h4>
                    <input type="hidden" name="lessonId" value={lesson.id} />
                    <input type="hidden" name="back" value={back} />
                    <Field label="Address" required>
                      {(p) => <Input {...p} name="url" type="url" placeholder="https://" />}
                    </Field>
                    <Field label="Title" required>
                      {(p) => <Input {...p} name="title" minLength={2} maxLength={160} />}
                    </Field>
                    <Button type="submit" variant="secondary" size="sm" className="self-start">
                      Add link
                    </Button>
                  </form>
                </div>

                <div className="flex flex-col gap-3">
                  <h4 className="font-semibold">Upload notes or a worksheet</h4>
                  {storage ? (
                    <FileUploader lessonId={lesson.id} />
                  ) : (
                    <Alert tone="info" title="File uploads are switched off">
                      PDF and image uploads need the academy’s Cloudflare R2 storage keys, which haven’t been added to the
                      site yet. Videos and links work now.
                    </Alert>
                  )}
                </div>
              </CardBody>
            </Card>
          </div>
        );
      }}
    </RolePortal>
  );
}
