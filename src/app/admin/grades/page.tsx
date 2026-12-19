import type { Metadata } from "next";
import { Flash } from "@/components/admin/flash";
import { RolePortal } from "@/components/layout/role-portal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Checkbox, Input } from "@/components/ui/input";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { db } from "@/lib/db";
import { listGradesForAdmin } from "@/modules/admin/academics";
import { ADMIN_PORTAL_ROLES } from "@/modules/admin/roles";
import { createGradeAction, updateGradeAction } from "../actions";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "Grades" };

export default async function GradesPage({ searchParams }: PageProps<"/admin/grades">) {
  const sp = await searchParams;
  return (
    <RolePortal roles={ADMIN_PORTAL_ROLES} navRole="ACADEMY_ADMIN" path="/admin/grades" title="Grades">
      {async (viewer) => {
        const grades = await listGradesForAdmin(db, viewer);
        return (
          <div className="flex flex-col gap-6">
            <Flash ok={sp.ok} error={sp.error} />
            <p className="max-w-2xl text-ink-600">
              Grades group courses and students. An inactive grade is hidden from registration and the public course list, but
              its courses and students are kept.
            </p>
            <Table>
              <caption className="sr-only">Grades</caption>
              <THead>
                <TR>
                  <TH>Level</TH>
                  <TH>Name and visibility</TH>
                  <TH className="text-right">Courses</TH>
                  <TH className="text-right">Students</TH>
                </TR>
              </THead>
              <TBody>
                {grades.map((g) => (
                  <TR key={g.id}>
                    <TD className="tabular-nums">{g.level}</TD>
                    <TD>
                      <form action={updateGradeAction} className="flex flex-wrap items-center gap-3">
                        <input type="hidden" name="id" value={g.id} />
                        <input type="hidden" name="back" value="/admin/grades" />
                        <Input name="name" defaultValue={g.name} aria-label={`Name of level ${g.level}`} className="h-9 w-40" required minLength={2} maxLength={60} />
                        <Checkbox name="isActive" defaultChecked={g.isActive} label="Active" />
                        <Button type="submit" size="sm" variant="ghost">
                          Save
                        </Button>
                        {!g.isActive && <Badge tone="neutral">Hidden</Badge>}
                      </form>
                    </TD>
                    <TD className="text-right tabular-nums">{g.courses}</TD>
                    <TD className="text-right tabular-nums">{g.students}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
            <form action={createGradeAction} className="flex flex-wrap items-end gap-3 rounded-[var(--radius-card)] border border-ink-200 bg-white p-4">
              <input type="hidden" name="back" value="/admin/grades" />
              <Field label="Level" required className="w-28">
                {(p) => <Input {...p} name="level" type="number" min={1} max={13} />}
              </Field>
              <Field label="Name" required className="w-56">
                {(p) => <Input {...p} name="name" placeholder="Grade 12" maxLength={60} />}
              </Field>
              <Button type="submit" variant="secondary">
                Add grade
              </Button>
            </form>
          </div>
        );
      }}
    </RolePortal>
  );
}
