import type { Metadata } from "next";
import Link from "next/link";
import { BookOpenCheck } from "lucide-react";
import { RolePortal } from "@/components/layout/role-portal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { db } from "@/lib/db";
import { listPendingEnrolments } from "@/modules/learning/enrolment";
import { ADMIN_PORTAL_ROLES } from "@/modules/admin/roles";
import { MEDIUM_LABEL } from "@/modules/public/catalogue";
import { decideEnrolmentAction } from "./actions";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "Course requests" };

const dateFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Colombo" });

export default function EnrolmentsPage() {
  return (
    <RolePortal roles={ADMIN_PORTAL_ROLES} navRole="ACADEMY_ADMIN" path="/admin/enrolments" title="Course requests">
      {async (viewer) => {
        const pending = await listPendingEnrolments(db, viewer);
        if (pending.length === 0) {
          return (
            <EmptyState
              icon={BookOpenCheck}
              title="No course requests waiting"
              description="When a student asks to join a paid course, the request appears here. Approve it once the fee is arranged."
            />
          );
        }
        return (
          <Table>
            <caption className="sr-only">Requests to join paid courses</caption>
            <THead>
              <TR>
                <TH>Student</TH>
                <TH>Course</TH>
                <TH>Guardian</TH>
                <TH>Requested</TH>
                <TH className="text-right">Decision</TH>
              </TR>
            </THead>
            <TBody>
              {pending.map((e) => (
                <TR key={e.id}>
                  <TD>
                    <Link href={`/admin/users/${e.student.id}`} className="font-semibold text-ink-900 hover:text-brand-700">
                      {e.student.name}
                    </Link>
                    <p className="text-ink-500">{e.student.studentProfile?.studentCode}</p>
                    <p className="text-ink-500">{e.student.studentProfile?.grade?.name}</p>
                  </TD>
                  <TD>
                    <p>{e.course.title}</p>
                    <Badge tone="neutral">{e.course.grade.name} · {MEDIUM_LABEL[e.course.medium]}</Badge>
                  </TD>
                  <TD>
                    <p>{e.student.studentProfile?.guardianName}</p>
                    <p className="text-ink-500">{e.student.studentProfile?.guardianPhone}</p>
                  </TD>
                  <TD className="whitespace-nowrap">{dateFmt.format(e.createdAt)}</TD>
                  <TD>
                    <form action={decideEnrolmentAction} className="flex justify-end gap-2">
                      <input type="hidden" name="enrolmentId" value={e.id} />
                      <Button type="submit" name="decision" value="approve" size="sm">Approve</Button>
                      <Button type="submit" name="decision" value="reject" size="sm" variant="secondary">Reject</Button>
                    </form>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        );
      }}
    </RolePortal>
  );
}
