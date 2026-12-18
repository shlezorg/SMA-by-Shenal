import type { Metadata } from "next";
import { UserCheck } from "lucide-react";
import { RolePortal } from "@/components/layout/role-portal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { db } from "@/lib/db";
import { listPendingRegistrations } from "@/modules/accounts/approval";
import { decideRegistrationAction } from "./actions";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "Registrations" };

const dateFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Colombo" });

export default function RegistrationsPage() {
  return (
    <RolePortal
      roles={["SUPER_ADMIN", "ACADEMY_ADMIN"]}
      navRole="ACADEMY_ADMIN"
      path="/admin/registrations"
      title="Registrations"
    >
      {async (viewer) => {
        const pending = await listPendingRegistrations(db, viewer);
        if (pending.length === 0) {
          return <EmptyState icon={UserCheck} title="No registrations waiting" description="New student registrations will appear here for approval." />;
        }
        return (
          <Table>
            <caption className="sr-only">Student registrations awaiting approval</caption>
            <THead>
              <TR>
                <TH>Student</TH>
                <TH>Grade</TH>
                <TH>Guardian</TH>
                <TH>Registered</TH>
                <TH className="text-right">Decision</TH>
              </TR>
            </THead>
            <TBody>
              {pending.map((u) => (
                <TR key={u.id}>
                  <TD>
                    <p className="font-semibold text-ink-900">{u.name}</p>
                    <p className="text-ink-500">{u.email}</p>
                    {u.studentProfile?.school && <p className="text-ink-500">{u.studentProfile.school}</p>}
                  </TD>
                  <TD>
                    <p>{u.studentProfile?.grade?.name ?? "Not set"}</p>
                    {u.studentProfile?.medium && (
                      <Badge tone="neutral">{u.studentProfile.medium === "SINHALA" ? "Sinhala" : "English"}</Badge>
                    )}
                  </TD>
                  <TD>
                    <p>{u.studentProfile?.guardianName}</p>
                    <p className="text-ink-500">{u.studentProfile?.guardianPhone}</p>
                    {u.studentProfile?.guardianEmail && <p className="text-ink-500">{u.studentProfile.guardianEmail}</p>}
                  </TD>
                  <TD className="whitespace-nowrap">{dateFmt.format(u.createdAt)}</TD>
                  <TD>
                    <form action={decideRegistrationAction} className="flex justify-end gap-2">
                      <input type="hidden" name="userId" value={u.id} />
                      <Button type="submit" name="decision" value="approve" size="sm">
                        Approve
                      </Button>
                      <Button type="submit" name="decision" value="reject" size="sm" variant="secondary">
                        Reject
                      </Button>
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
