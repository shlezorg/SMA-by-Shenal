import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, PencilLine } from "lucide-react";
import { CourseForm } from "@/components/admin/course-form";
import { Flash } from "@/components/admin/flash";
import { PublishBadge } from "@/components/admin/status-badge";
import { RolePortal } from "@/components/layout/role-portal";
import { ConfirmButton } from "@/components/teaching/confirm-button";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/input";
import { hasPermission } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { describeInterval, formatMoney } from "@/lib/money";
import { getCourseForAdmin, listAssignableTeachers, listGradesForAdmin } from "@/modules/admin/academics";
import { AdminNotFoundError } from "@/modules/admin/errors";
import { ADMIN_PORTAL_ROLES } from "@/modules/admin/roles";
import { MEDIUM_LABEL } from "@/modules/public/catalogue";
import { UUID_RE } from "@/modules/teaching/page-helpers";
import { assignTeacherAction, deleteCourseAction, removeTeacherAction, setCourseStatusAction, updateCourseAction } from "../../actions";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "Course" };

function StatusForm({ id, back, status, label, variant = "secondary" }: { id: string; back: string; status: string; label: string; variant?: "primary" | "secondary" | "ghost" }) {
  return (
    <form action={setCourseStatusAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="back" value={back} />
      <input type="hidden" name="status" value={status} />
      <Button type="submit" size="sm" variant={variant}>
        {label}
      </Button>
    </form>
  );
}

export default async function AdminCoursePage({ params, searchParams }: PageProps<"/admin/courses/[courseId]">) {
  const { courseId } = await params;
  if (!UUID_RE.test(courseId)) notFound();
  const sp = await searchParams;
  const back = `/admin/courses/${courseId}`;
  return (
    <RolePortal roles={ADMIN_PORTAL_ROLES} navRole="ACADEMY_ADMIN" path={back} navPath="/admin/courses" title="Course">
      {async (viewer) => {
        let course;
        try {
          course = await getCourseForAdmin(db, viewer, courseId);
        } catch (e) {
          if (e instanceof AdminNotFoundError) notFound();
          throw e;
        }
        const canAssign = hasPermission(viewer, "teachers.manage");
        const [grades, teachers] = await Promise.all([listGradesForAdmin(db, viewer), canAssign ? listAssignableTeachers(db, viewer) : []]);
        const assignedIds = new Set(course.teachers.map((t) => t.teacher.id));
        const available = teachers.filter((t) => !assignedIds.has(t.id));
        const published = course.lessonCounts.PUBLISHED ?? 0;
        const canDelete = course.status === "DRAFT" && course._count.subjects + course._count.enrolments + course.plans.length === 0;
        return (
          <div className="flex flex-col gap-6">
            <Link href="/admin/courses" className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-brand-700 hover:underline">
              <ArrowLeft className="size-4" aria-hidden="true" />
              All courses
            </Link>
            <header className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap gap-2">
                  <Badge>{course.grade.name}</Badge>
                  <Badge tone="neutral">{MEDIUM_LABEL[course.medium]}</Badge>
                  {course.isFree && <Badge tone="success">Free</Badge>}
                  <PublishBadge status={course.status} />
                </div>
                <h2 className="text-2xl">{course.title}</h2>
                <p className="text-sm text-ink-600">
                  {published} published lesson{published === 1 ? "" : "s"}
                  {course.lessonCounts.DRAFT ? `, ${course.lessonCounts.DRAFT} draft` : ""} · {course.enrolmentCounts.ACTIVE ?? 0} active student
                  {(course.enrolmentCounts.ACTIVE ?? 0) === 1 ? "" : "s"}
                  {course.enrolmentCounts.PENDING ? `, ${course.enrolmentCounts.PENDING} waiting for approval` : ""}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {course.status !== "PUBLISHED" && <StatusForm id={course.id} back={back} status="PUBLISHED" label="Publish course" variant="primary" />}
                {course.status === "PUBLISHED" && <StatusForm id={course.id} back={back} status="DRAFT" label="Move back to draft" />}
                {course.status !== "ARCHIVED" && !canDelete && <StatusForm id={course.id} back={back} status="ARCHIVED" label="Archive" variant="ghost" />}
                {canDelete && (
                  <form action={deleteCourseAction}>
                    <input type="hidden" name="id" value={course.id} />
                    <input type="hidden" name="back" value={back} />
                    <ConfirmButton message={`Delete the empty course “${course.title}”?`} size="sm" variant="ghost" className="text-danger-700 hover:bg-danger-50">
                      Delete course
                    </ConfirmButton>
                  </form>
                )}
              </div>
            </header>

            <Flash ok={sp.ok} error={sp.error} />
            {course.status !== "PUBLISHED" && published === 0 && (
              <p className="text-sm text-ink-600">This course has no published lessons yet. Students who join would see an empty course.</p>
            )}

            <div className="flex flex-wrap gap-3">
              <ButtonLink href={`/teacher/courses/${course.id}`} variant="secondary" size="sm">
                <PencilLine aria-hidden="true" />
                Edit lessons
              </ButtonLink>
              {course.status === "PUBLISHED" && (
                <ButtonLink href={`/courses/${course.slug}`} variant="ghost" size="sm" target="_blank">
                  <ExternalLink aria-hidden="true" />
                  View public page
                </ButtonLink>
              )}
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Teachers</CardTitle>
              </CardHeader>
              <CardBody className="flex flex-col gap-4">
                {course.teachers.length === 0 ? (
                  <p className="text-ink-600">No teacher is assigned. Only administrators can edit the lessons until one is.</p>
                ) : (
                  <ul className="flex flex-col divide-y divide-ink-100">
                    {course.teachers.map((t) => (
                      <li key={t.teacher.id} className="flex flex-wrap items-center gap-3 py-2">
                        <div className="flex-1">
                          <Link href={`/admin/users/${t.teacher.id}`} className="font-semibold text-ink-900 hover:text-brand-700">
                            {t.teacher.name}
                          </Link>
                          <p className="text-sm text-ink-500">{t.teacher.email}</p>
                        </div>
                        <Badge tone={t.role === "LEAD" ? "brand" : "neutral"}>{t.role === "LEAD" ? "Lead teacher" : "Assistant"}</Badge>
                        {canAssign && (
                          <form action={removeTeacherAction}>
                            <input type="hidden" name="id" value={course.id} />
                            <input type="hidden" name="teacherId" value={t.teacher.id} />
                            <input type="hidden" name="back" value={back} />
                            <ConfirmButton message={`Remove ${t.teacher.name} from this course?`} size="sm" variant="ghost">
                              Remove
                            </ConfirmButton>
                          </form>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                {canAssign &&
                  (available.length > 0 ? (
                    <form action={assignTeacherAction} className="flex flex-wrap items-end gap-3">
                      <input type="hidden" name="id" value={course.id} />
                      <input type="hidden" name="back" value={back} />
                      <Field label="Teacher" className="w-72">
                        {(p) => (
                          <Select {...p} name="teacherId" required defaultValue="">
                            <option value="" disabled>
                              Choose a teacher
                            </option>
                            {available.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name} ({t.email})
                              </option>
                            ))}
                          </Select>
                        )}
                      </Field>
                      <Field label="Role" className="w-40">
                        {(p) => (
                          <Select {...p} name="role" defaultValue="LEAD">
                            <option value="LEAD">Lead teacher</option>
                            <option value="ASSISTANT">Assistant</option>
                          </Select>
                        )}
                      </Field>
                      <Button type="submit" variant="secondary">
                        Assign
                      </Button>
                    </form>
                  ) : (
                    <p className="text-sm text-ink-600">
                      {teachers.length === 0 ? (
                        <>
                          There are no teacher accounts yet. <Link href="/admin/users/new" className="font-semibold text-brand-700 underline">Create one</Link>.
                        </>
                      ) : (
                        "Every teacher is already assigned."
                      )}
                    </p>
                  ))}
              </CardBody>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Fees</CardTitle>
              </CardHeader>
              <CardBody className="flex flex-col gap-3">
                {course.plans.length === 0 ? (
                  <p className="text-ink-600">{course.isFree ? "This is a free course." : "No fee plan is linked to this course yet."}</p>
                ) : (
                  <ul className="flex flex-col gap-1">
                    {course.plans.map((p) => (
                      <li key={p.id} className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{p.name}</span>
                        <span className="text-ink-600">
                          {formatMoney(p.amountMinor, p.currency)} {describeInterval(p.interval, p.intervalCount)}
                        </span>
                        {!p.isActive && <Badge tone="neutral">Inactive</Badge>}
                      </li>
                    ))}
                  </ul>
                )}
                {hasPermission(viewer, "pricing.manage") && (
                  <Link href="/admin/fees" className="self-start text-sm font-semibold text-brand-700 underline">
                    Manage fee plans
                  </Link>
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Course details</CardTitle>
              </CardHeader>
              <CardBody>
                <CourseForm
                  action={updateCourseAction}
                  back={back}
                  grades={grades}
                  submit="Save details"
                  values={{ id: course.id, title: course.title, slug: course.slug, gradeId: course.gradeId, medium: course.medium, summary: course.summary, description: course.description, isFree: course.isFree }}
                />
              </CardBody>
            </Card>
          </div>
        );
      }}
    </RolePortal>
  );
}
