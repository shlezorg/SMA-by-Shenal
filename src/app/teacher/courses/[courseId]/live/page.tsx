import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Video } from "lucide-react";
import { RolePortal } from "@/components/layout/role-portal";
import { ConfirmButton } from "@/components/teaching/confirm-button";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { db } from "@/lib/db";
import { listCourseClasses } from "@/modules/live/classes";
import { getZoom } from "@/modules/live/provider";
import { getCourseForStaff } from "@/modules/teaching/content";
import { formError, loadOr404, UUID_RE } from "@/modules/teaching/page-helpers";
import { TEACHING_ROLES } from "@/modules/teaching/roles";
import { cancelLiveClassAction, createLiveClassAction, rescheduleLiveClassAction } from "../../../live-actions";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "Live classes" };

const dateFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Colombo" });
const dayInput = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Colombo" });
const timeInput = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Colombo" });

const STATUS = {
  SCHEDULED: { tone: "brand", label: "Scheduled" },
  LIVE: { tone: "danger", label: "Live now" },
  COMPLETED: { tone: "success", label: "Completed" },
  CANCELLED: { tone: "neutral", label: "Cancelled" },
} as const;

export default async function TeacherLivePage({ params, searchParams }: PageProps<"/teacher/courses/[courseId]/live">) {
  const { courseId } = await params;
  if (!UUID_RE.test(courseId)) notFound();
  const sp = await searchParams;
  const error = formError(sp.error);
  const warn = formError(sp.warn);
  const back = `/teacher/courses/${courseId}`;
  return (
    <RolePortal roles={TEACHING_ROLES} navRole="TEACHER" path={`${back}/live`} navPath="/teacher" title="Live classes">
      {async (user) => {
        const course = await loadOr404(() => getCourseForStaff(db, user, courseId));
        const classes = await listCourseClasses(db, user, courseId);
        const zoomOn = !!getZoom();
        return (
          <div className="flex max-w-4xl flex-col gap-6">
            <Link href={back} className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-brand-700 hover:underline">
              <ArrowLeft className="size-4" aria-hidden="true" />
              {course.title}
            </Link>
            {error && <Alert tone="danger" title={error} />}
            {warn && <Alert tone="warning" title={warn} />}
            {sp.ok && !error && !warn && <Alert tone="success" title="Saved. Enrolled students were notified." />}

            <form action={createLiveClassAction} className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-ink-200 bg-white p-5">
              <h2 className="text-lg">Schedule a class</h2>
              <input type="hidden" name="courseId" value={courseId} />
              <Field label="Title" required>{(p) => <Input {...p} name="title" maxLength={150} />}</Field>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Date (Sri Lanka time)" required>{(p) => <Input {...p} name="date" type="date" />}</Field>
                <Field label="Start time" required>{(p) => <Input {...p} name="time" type="time" />}</Field>
                <Field label="Length (minutes)" required>{(p) => <Input {...p} name="durationMin" type="number" min={15} max={240} defaultValue={60} />}</Field>
              </div>
              <Field label="Description" hint="Optional. Shown to enrolled students.">{(p) => <Textarea {...p} name="description" rows={2} maxLength={1000} />}</Field>
              <Field
                label="Meeting"
                hint={zoomOn ? "Zoom creates the meeting for you." : "Zoom is not connected on this site yet, so paste a meeting link."}
              >
                {(p) => (
                  <Select {...p} name="provider" defaultValue={zoomOn ? "ZOOM" : "MANUAL_LINK"}>
                    {zoomOn && <option value="ZOOM">Create a Zoom meeting</option>}
                    <option value="MANUAL_LINK">I will paste a meeting link</option>
                  </Select>
                )}
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Meeting link" hint="Only needed when pasting a link (Zoom, Google Meet…). Must start with https://">
                  {(p) => <Input {...p} name="joinUrl" type="url" placeholder="https://" />}
                </Field>
                <Field label="Passcode" hint="Optional.">{(p) => <Input {...p} name="passcode" maxLength={60} />}</Field>
              </div>
              <Button type="submit" className="self-start">Schedule class</Button>
            </form>

            <section aria-labelledby="classes" className="flex flex-col gap-3">
              <h2 id="classes" className="text-lg">Classes</h2>
              {classes.length === 0 ? (
                <EmptyState icon={Video} title="No classes scheduled" description="Scheduled classes appear on the public timetable and in each enrolled student’s portal." />
              ) : (
                <ul className="flex flex-col gap-3">
                  {classes.map((c) => {
                    const present = c.attendance.filter((a) => a.status === "PRESENT" || a.status === "LATE").length;
                    return (
                      <li key={c.id} className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-ink-200 bg-white p-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-bold text-ink-900">{c.title}</p>
                          <Badge tone={STATUS[c.status].tone}>{STATUS[c.status].label}</Badge>
                          <Badge tone="neutral">{c.provider === "ZOOM" ? "Zoom" : "Pasted link"}</Badge>
                        </div>
                        <p className="text-sm text-ink-600">
                          {dateFmt.format(c.startsAt)} – {timeInput.format(c.endsAt)} · {present} {present === 1 ? "student has" : "students have"} clicked join
                        </p>
                        {c.joinUrl && c.status !== "CANCELLED" && (
                          <a href={c.joinUrl} target="_blank" rel="noopener noreferrer" className="self-start text-sm font-semibold text-brand-700 hover:underline">
                            Open meeting link (opens in a new tab)
                          </a>
                        )}
                        {c.status === "SCHEDULED" && (
                          <div className="flex flex-wrap items-end gap-3">
                            <form action={rescheduleLiveClassAction} className="flex flex-wrap items-end gap-2">
                              <input type="hidden" name="courseId" value={courseId} />
                              <input type="hidden" name="id" value={c.id} />
                              <Field label="New date">{(p) => <Input {...p} name="date" type="date" defaultValue={dayInput.format(c.startsAt)} />}</Field>
                              <Field label="New time">{(p) => <Input {...p} name="time" type="time" defaultValue={timeInput.format(c.startsAt)} />}</Field>
                              <Field label="Minutes">{(p) => <Input {...p} name="durationMin" type="number" min={15} max={240} defaultValue={Math.round((c.endsAt.getTime() - c.startsAt.getTime()) / 60000)} className="w-24" />}</Field>
                              <Button type="submit" variant="secondary" size="sm">Move</Button>
                            </form>
                            <form action={cancelLiveClassAction}>
                              <input type="hidden" name="courseId" value={courseId} />
                              <input type="hidden" name="id" value={c.id} />
                              <ConfirmButton variant="ghost" size="sm" message="Cancel this class? Enrolled students will be told.">Cancel class</ConfirmButton>
                            </form>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        );
      }}
    </RolePortal>
  );
}
