import type { Metadata } from "next";
import Link from "next/link";
import { PendingButton } from "@/components/admin/pending-button";
import { RolePortal } from "@/components/layout/role-portal";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/input";
import { requirePermission } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { ADMIN_PORTAL_ROLES } from "@/modules/admin/roles";
import { packSummaries } from "@/modules/assessments/textbook-packs";
import { importTextbookAction } from "./actions";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;
/** Importing a whole grade writes a few hundred questions. */
export const maxDuration = 300;

export const metadata: Metadata = { title: "Textbook question banks" };

const MEDIUM = { ENGLISH: "English medium", SINHALA: "Sinhala medium" } as const;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

export default async function TextbooksPage({ searchParams }: PageProps<"/admin/textbooks">) {
  const sp = await searchParams;
  return (
    <RolePortal roles={ADMIN_PORTAL_ROLES} navRole="ACADEMY_ADMIN" path="/admin/textbooks" title="Textbook question banks">
      {async (viewer) => {
        requirePermission(viewer, "academics.manage");
        const [packs, courses] = await Promise.all([
          packSummaries(),
          db.course.findMany({
            where: { status: { not: "ARCHIVED" } },
            orderBy: [{ grade: { level: "asc" } }, { title: "asc" }],
            select: { id: true, title: true, medium: true, status: true, grade: { select: { level: true } } },
          }),
        ]);
        const error = one(sp.error);
        return (
          <div className="flex flex-col gap-6">
            {one(sp.ok) === "imported" && (
              <Alert tone="success" title={`Imported ${one(sp.questions) ?? 0} questions and ${one(sp.quizzes) ?? 0} draft quizzes.`}>
                {Number(one(sp.skipped) ?? 0) > 0 && <p>{one(sp.skipped)} questions were already in the course and were left as they are.</p>}
                <p>
                  The quizzes are drafts, so students can’t see them yet.{" "}
                  <Link href={`/teacher/courses/${one(sp.course)}/assessments`} className="font-semibold underline">
                    Review and publish the quizzes
                  </Link>
                  .
                </p>
              </Alert>
            )}
            {error && <Alert tone="danger" title={error.slice(0, 300)} />}
            <div className="max-w-prose space-y-2 text-ink-700">
              <p>
                Practice questions written chapter by chapter to follow the government Mathematics textbooks (Educational Publications
                Department). The questions are original; they follow each chapter’s topics and level.
              </p>
              <p>
                Importing adds one part per textbook part, one topic per chapter, the chapter’s questions to the question bank, and a{" "}
                <strong>draft</strong> quiz for each chapter. Nothing is shown to students until you publish a quiz. You can run an
                import again: anything already there is kept as it is, so if one is interrupted, just run it again.
              </p>
            </div>
            {packs.length === 0 ? (
              <p className="text-ink-600">No textbook packs are installed.</p>
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">
                {packs.map((p) => {
                  const options = courses.filter((c) => c.grade.level === p.grade);
                  return (
                    <Card key={p.id}>
                      <CardHeader>
                        <div className="flex flex-wrap gap-2">
                          <Badge tone="neutral">Grade {p.grade}</Badge>
                          <Badge tone="neutral">{MEDIUM[p.medium]}</Badge>
                        </div>
                        <CardTitle>{p.title}</CardTitle>
                        <CardDescription>
                          {p.chapters} chapters · {p.questions} questions · {p.source}
                        </CardDescription>
                      </CardHeader>
                      <CardBody>
                        <form action={importTextbookAction} className="flex flex-wrap items-end gap-3">
                          <input type="hidden" name="packId" value={p.id} />
                          <Field label="Add to course" className="min-w-64 flex-1">
                            {(f) => (
                              <Select {...f} name="courseId" defaultValue={options.find((c) => c.medium === p.medium)?.id ?? "new"}>
                                <option value="new">Create a new draft course</option>
                                {options.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.title} ({c.medium === "ENGLISH" ? "English" : "Sinhala"}, {c.status.toLowerCase()})
                                  </option>
                                ))}
                              </Select>
                            )}
                          </Field>
                          <PendingButton pendingText="Importing… (up to a minute)">Import</PendingButton>
                        </form>
                      </CardBody>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        );
      }}
    </RolePortal>
  );
}
