import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Flash } from "@/components/admin/flash";
import { EnrolmentBadge, PublishBadge, UserStatusBadge } from "@/components/admin/status-badge";
import { RolePortal } from "@/components/layout/role-portal";
import { ConfirmButton } from "@/components/teaching/confirm-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { roleLabel } from "@/config/navigation";
import { ADMIN_ROLES, hasPermission } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { listLinksForUser } from "@/modules/accounts/parents";
import { relationshipLabel } from "@/modules/accounts/relationships";
import { listCoursesForAdmin, listGradesForAdmin } from "@/modules/admin/academics";
import { AdminNotFoundError } from "@/modules/admin/errors";
import { ADMIN_PORTAL_ROLES } from "@/modules/admin/roles";
import { getUserForAdmin, grantableRoles } from "@/modules/admin/users";
import { UUID_RE } from "@/modules/teaching/page-helpers";
import {
  enrolStudentAction,
  grantRoleAction,
  resendPasswordLinkAction,
  revokeParentLinkAction,
  revokeRoleAction,
  revokeSessionsAction,
  setEnrolmentStatusAction,
  setUserStatusAction,
  updateStudentProfileAction,
} from "../../actions";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "Account" };

const dateFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "Asia/Colombo" });
const dateTimeFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Colombo" });

function Hidden({ fields }: { fields: Record<string, string> }) {
  return (
    <>
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
    </>
  );
}

export default async function AdminUserPage({ params, searchParams }: PageProps<"/admin/users/[userId]">) {
  const { userId } = await params;
  if (!UUID_RE.test(userId)) notFound();
  const sp = await searchParams;
  const back = `/admin/users/${userId}`;
  return (
    <RolePortal roles={ADMIN_PORTAL_ROLES} navRole="ACADEMY_ADMIN" path={back} navPath="/admin/users" title="Account">
      {async (viewer) => {
        let u;
        try {
          u = await getUserForAdmin(db, viewer, userId);
        } catch (e) {
          if (e instanceof AdminNotFoundError) notFound();
          throw e;
        }
        const roles = u.roles.map((r) => r.role);
        const self = viewer.id === u.id;
        const isAdminAccount = roles.some((r) => ADMIN_ROLES.has(r));
        const canManage = !self && hasPermission(viewer, "users.manage") && (!isAdminAccount || hasPermission(viewer, "roles.manage"));
        const grantable = canManage ? grantableRoles(viewer) : [];
        const isStudent = roles.includes("STUDENT");
        const canEnrol = !self && isStudent && hasPermission(viewer, "enrolments.manage");
        const [grades, courses, links] = await Promise.all([
          isStudent ? listGradesForAdmin(db, viewer) : [],
          canEnrol ? listCoursesForAdmin(db, viewer) : [],
          listLinksForUser(db, viewer, u.id),
        ]);
        const enrolledActive = new Set(u.enrolments.filter((e) => e.status === "ACTIVE").map((e) => e.course.id));
        const enrollable = courses.filter((c) => c.status !== "ARCHIVED" && !enrolledActive.has(c.id));
        const sp2 = u.studentProfile;

        return (
          <div className="flex flex-col gap-6">
            <Link href="/admin/users" className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-brand-700 hover:underline">
              <ArrowLeft className="size-4" aria-hidden="true" />
              All users
            </Link>
            <header className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-2xl">{u.name}</h2>
                <UserStatusBadge status={u.status} />
                {roles.map((r) => (
                  <Badge key={r} tone="neutral">
                    {roleLabel[r]}
                  </Badge>
                ))}
              </div>
              <p className="text-ink-600">
                {u.email}
                {sp2 && ` · ${sp2.studentCode}`}
              </p>
              <p className="text-sm text-ink-500">
                Joined {dateFmt.format(u.createdAt)} · {u.lastLoginAt ? `last signed in ${dateTimeFmt.format(u.lastLoginAt)}` : "never signed in"} ·{" "}
                {u._count.sessions} active session{u._count.sessions === 1 ? "" : "s"}
                {!u.hasPassword && " · no password set yet"}
              </p>
            </header>
            <Flash ok={sp.ok} error={sp.error} />
            {self && <p className="text-sm text-ink-600">This is your own account. Another administrator has to change its status or roles.</p>}

            {canManage && (
              <Card>
                <CardHeader>
                  <CardTitle>Account access</CardTitle>
                </CardHeader>
                <CardBody className="flex flex-wrap gap-3">
                  {u.status === "PENDING" ? (
                    <p className="text-ink-600">
                      This registration is waiting for approval on the <Link href="/admin/registrations" className="font-semibold text-brand-700 underline">Registrations</Link> page.
                    </p>
                  ) : (
                    <>
                      {u.status !== "ACTIVE" && (
                        <form action={setUserStatusAction}>
                          <Hidden fields={{ id: u.id, back, status: "ACTIVE" }} />
                          <Button type="submit" size="sm">
                            Reactivate
                          </Button>
                        </form>
                      )}
                      {u.status === "ACTIVE" && (
                        <form action={setUserStatusAction}>
                          <Hidden fields={{ id: u.id, back, status: "SUSPENDED" }} />
                          <ConfirmButton message={`Suspend ${u.name}? They will be signed out and can't use the portal until reactivated.`} size="sm" variant="secondary">
                            Suspend
                          </ConfirmButton>
                        </form>
                      )}
                      {u.status !== "DEACTIVATED" && (
                        <form action={setUserStatusAction}>
                          <Hidden fields={{ id: u.id, back, status: "DEACTIVATED" }} />
                          <ConfirmButton message={`Close ${u.name}'s account? Their records are kept and it can be reactivated later.`} size="sm" variant="ghost" className="text-danger-700 hover:bg-danger-50">
                            Close account
                          </ConfirmButton>
                        </form>
                      )}
                    </>
                  )}
                  {u._count.sessions > 0 && (
                    <form action={revokeSessionsAction}>
                      <Hidden fields={{ id: u.id, back }} />
                      <Button type="submit" size="sm" variant="ghost">
                        Sign out everywhere
                      </Button>
                    </form>
                  )}
                  {u.status === "ACTIVE" && !roles.includes("STUDENT") && (
                    <form action={resendPasswordLinkAction}>
                      <Hidden fields={{ id: u.id, back }} />
                      <Button type="submit" size="sm" variant="ghost">
                        Email a password link
                      </Button>
                    </form>
                  )}
                </CardBody>
              </Card>
            )}

            {(grantable.length > 0 || roles.some((r) => grantable.includes(r))) && (
              <Card>
                <CardHeader>
                  <CardTitle>Staff roles</CardTitle>
                </CardHeader>
                <CardBody className="flex flex-col gap-4">
                  <ul className="flex flex-wrap gap-2">
                    {roles
                      .filter((r) => grantable.includes(r))
                      .map((r) => (
                        <li key={r}>
                          <form action={revokeRoleAction} className="inline-flex items-center gap-2 rounded-full border border-ink-200 py-1 pr-1 pl-3">
                            <Hidden fields={{ id: u.id, back, role: r }} />
                            <span className="text-sm font-medium">{roleLabel[r]}</span>
                            <ConfirmButton message={`Remove the ${roleLabel[r]} role from ${u.name}?`} size="sm" variant="ghost" className="h-7 px-2 text-xs">
                              Remove
                            </ConfirmButton>
                          </form>
                        </li>
                      ))}
                  </ul>
                  {grantable.filter((r) => !roles.includes(r)).length > 0 && u.status === "ACTIVE" && (
                    <form action={grantRoleAction} className="flex flex-wrap items-end gap-3">
                      <Hidden fields={{ id: u.id, back }} />
                      <Field label="Add a role" className="w-64">
                        {(p) => (
                          <Select {...p} name="role" defaultValue="">
                            <option value="" disabled>
                              Choose a role
                            </option>
                            {grantable
                              .filter((r) => !roles.includes(r))
                              .map((r) => (
                                <option key={r} value={r}>
                                  {roleLabel[r]}
                                </option>
                              ))}
                          </Select>
                        )}
                      </Field>
                      <Button type="submit" variant="secondary">
                        Add role
                      </Button>
                    </form>
                  )}
                </CardBody>
              </Card>
            )}

            {u.courseAssignments.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>Teaches</CardTitle>
                </CardHeader>
                <CardBody>
                  <ul className="flex flex-col gap-2">
                    {u.courseAssignments.map((a) => (
                      <li key={a.course.id} className="flex items-center gap-2">
                        <Link href={`/admin/courses/${a.course.id}`} className="font-medium text-brand-700 hover:underline">
                          {a.course.title}
                        </Link>
                        <PublishBadge status={a.course.status} />
                        <span className="text-sm text-ink-500">{a.role === "LEAD" ? "Lead teacher" : "Assistant"}</span>
                      </li>
                    ))}
                  </ul>
                </CardBody>
              </Card>
            )}

            {isStudent && (
              <Card>
                <CardHeader>
                  <CardTitle>Courses</CardTitle>
                </CardHeader>
                <CardBody className="flex flex-col gap-4">
                  {u.enrolments.length === 0 ? (
                    <p className="text-ink-600">Not enrolled in any course.</p>
                  ) : (
                    <Table>
                      <caption className="sr-only">Enrolments</caption>
                      <THead>
                        <TR>
                          <TH>Course</TH>
                          <TH>Status</TH>
                          <TH>Access</TH>
                          <TH>
                            <span className="sr-only">Actions</span>
                          </TH>
                        </TR>
                      </THead>
                      <TBody>
                        {u.enrolments.map((e) => (
                          <TR key={e.id}>
                            <TD>
                              <Link href={`/admin/courses/${e.course.id}`} className="font-medium hover:text-brand-700">
                                {e.course.title}
                              </Link>
                              <p className="text-xs text-ink-500">{e.source === "FREE_COURSE" ? "Joined free course" : e.source === "MANUAL" ? "Added by the academy" : e.source === "TRIAL" ? "Trial" : "Subscription"}</p>
                            </TD>
                            <TD>
                              <EnrolmentBadge status={e.status} />
                            </TD>
                            <TD className="text-sm">
                              {dateFmt.format(e.startsAt)} – {e.endsAt ? dateFmt.format(e.endsAt) : "open-ended"}
                            </TD>
                            <TD>
                              {canEnrol && e.status !== "PENDING" && (
                                <div className="flex justify-end gap-1">
                                  {e.status === "ACTIVE" && (
                                    <form action={setEnrolmentStatusAction}>
                                      <Hidden fields={{ enrolmentId: e.id, back, status: "SUSPENDED" }} />
                                      <Button type="submit" size="sm" variant="ghost">
                                        Pause
                                      </Button>
                                    </form>
                                  )}
                                  {e.status === "SUSPENDED" && (
                                    <form action={setEnrolmentStatusAction}>
                                      <Hidden fields={{ enrolmentId: e.id, back, status: "ACTIVE" }} />
                                      <Button type="submit" size="sm" variant="ghost">
                                        Restore
                                      </Button>
                                    </form>
                                  )}
                                  {(e.status === "ACTIVE" || e.status === "SUSPENDED") && (
                                    <form action={setEnrolmentStatusAction}>
                                      <Hidden fields={{ enrolmentId: e.id, back, status: "CANCELLED" }} />
                                      <ConfirmButton message={`Cancel ${u.name}'s place in ${e.course.title}? Their progress is kept.`} size="sm" variant="ghost" className="text-danger-700">
                                        Cancel
                                      </ConfirmButton>
                                    </form>
                                  )}
                                </div>
                              )}
                              {e.status === "PENDING" && (
                                <Link href="/admin/enrolments" className="text-sm font-semibold text-brand-700 underline">
                                  Decide request
                                </Link>
                              )}
                            </TD>
                          </TR>
                        ))}
                      </TBody>
                    </Table>
                  )}
                  {canEnrol && u.status === "ACTIVE" && enrollable.length > 0 && (
                    <form action={enrolStudentAction} className="flex flex-wrap items-end gap-3 border-t border-ink-100 pt-4">
                      <Hidden fields={{ id: u.id, back }} />
                      <Field label="Enrol in a course" className="w-80">
                        {(p) => (
                          <Select {...p} name="courseId" required defaultValue="">
                            <option value="" disabled>
                              Choose a course
                            </option>
                            {enrollable.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.title}
                                {c.status === "DRAFT" ? " (draft)" : ""}
                              </option>
                            ))}
                          </Select>
                        )}
                      </Field>
                      <Field label="Access until" hint="Optional. Leave empty for no end date.">
                        {(p) => <Input {...p} name="endsAt" type="date" className="w-44" />}
                      </Field>
                      <Button type="submit" variant="secondary">
                        Enrol
                      </Button>
                    </form>
                  )}
                  {canEnrol && u.status !== "ACTIVE" && <p className="text-sm text-ink-600">Activate the account before enrolling the student.</p>}
                </CardBody>
              </Card>
            )}

            {links.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>{isStudent ? "Linked parents and guardians" : "Linked children"}</CardTitle>
                </CardHeader>
                <CardBody>
                  <ul className="flex flex-col gap-2">
                    {links.map((l) => {
                      const other = l.parent.id === u.id ? l.student : l.parent;
                      return (
                        <li key={l.id} className="flex flex-wrap items-center gap-2">
                          <Link href={`/admin/users/${other.id}`} className="font-medium text-brand-700 hover:underline">
                            {other.name}
                          </Link>
                          <span className="text-sm text-ink-500">{relationshipLabel(l.relationship)}</span>
                          <Badge tone={l.status === "ACTIVE" ? "success" : l.status === "PENDING" ? "warning" : "neutral"}>
                            {l.status === "ACTIVE" ? "Linked" : l.status === "PENDING" ? "Waiting for review" : "Ended"}
                          </Badge>
                          {l.status === "PENDING" && (
                            <Link href="/admin/parent-links" className="text-sm font-semibold text-brand-700 underline">
                              Review
                            </Link>
                          )}
                          {l.status === "ACTIVE" && (
                            <form action={revokeParentLinkAction}>
                              <Hidden fields={{ id: l.id, back }} />
                              <ConfirmButton message={`End the link between ${l.parent.name} and ${l.student.name}?`} size="sm" variant="ghost" className="text-danger-700">
                                End link
                              </ConfirmButton>
                            </form>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </CardBody>
              </Card>
            )}

            {sp2 && (
              <Card>
                <CardHeader>
                  <CardTitle>Student details</CardTitle>
                </CardHeader>
                <CardBody>
                  {canManage ? (
                    <form action={updateStudentProfileAction} className="grid max-w-3xl gap-4 sm:grid-cols-2">
                      <Hidden fields={{ id: u.id, back }} />
                      <Field label="Grade">
                        {(p) => (
                          <Select {...p} name="gradeId" defaultValue={sp2.gradeId ?? ""}>
                            <option value="">Not set</option>
                            {grades.map((g) => (
                              <option key={g.id} value={g.id}>
                                {g.name}
                              </option>
                            ))}
                          </Select>
                        )}
                      </Field>
                      <Field label="Medium">
                        {(p) => (
                          <Select {...p} name="medium" defaultValue={sp2.medium ?? ""}>
                            <option value="">Not set</option>
                            <option value="SINHALA">Sinhala medium</option>
                            <option value="ENGLISH">English medium</option>
                          </Select>
                        )}
                      </Field>
                      <Field label="School">{(p) => <Input {...p} name="school" defaultValue={sp2.school ?? ""} maxLength={160} />}</Field>
                      <Field label="District">{(p) => <Input {...p} name="district" defaultValue={sp2.district ?? ""} maxLength={80} />}</Field>
                      <Field label="Guardian name">{(p) => <Input {...p} name="guardianName" defaultValue={sp2.guardianName ?? ""} maxLength={120} />}</Field>
                      <Field label="Guardian phone">{(p) => <Input {...p} name="guardianPhone" defaultValue={sp2.guardianPhone ?? ""} maxLength={40} />}</Field>
                      <Field label="Guardian email">{(p) => <Input {...p} name="guardianEmail" type="email" defaultValue={sp2.guardianEmail ?? ""} maxLength={200} />}</Field>
                      <div className="flex items-end">
                        <Button type="submit" variant="secondary">
                          Save details
                        </Button>
                      </div>
                    </form>
                  ) : (
                    <dl className="grid gap-2 sm:grid-cols-2">
                      <div><dt className="text-sm text-ink-500">Grade</dt><dd>{sp2.grade?.name ?? "Not set"}</dd></div>
                      <div><dt className="text-sm text-ink-500">Guardian</dt><dd>{sp2.guardianName ?? "Not given"}</dd></div>
                    </dl>
                  )}
                </CardBody>
              </Card>
            )}

            {u.history.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>Recent changes</CardTitle>
                </CardHeader>
                <CardBody>
                  <ul className="flex flex-col gap-1.5 text-sm">
                    {u.history.map((h) => (
                      <li key={h.id} className="flex flex-wrap gap-x-2">
                        <span className="text-ink-500 tabular-nums">{dateTimeFmt.format(h.createdAt)}</span>
                        <code className="text-ink-800">{h.action}</code>
                        <span className="text-ink-600">by {h.actor?.name ?? "the system"}</span>
                      </li>
                    ))}
                  </ul>
                </CardBody>
              </Card>
            )}
          </div>
        );
      }}
    </RolePortal>
  );
}
