import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft, BookOpen, CheckCircle2, ClipboardCheck, Eye } from "lucide-react";
import { EnrolmentBadge } from "@/components/admin/status-badge";
import { RolePortal } from "@/components/layout/role-portal";
import { Alert } from "@/components/ui/alert";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Progress } from "@/components/ui/progress";
import { Stat } from "@/components/ui/stat";
import { db } from "@/lib/db";
import { getChildOverview } from "@/modules/accounts/parents";
import { listResultsForStudent } from "@/modules/assessments/attempts";
import { UUID_RE } from "@/modules/teaching/page-helpers";
import { getT } from "@/i18n/server";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Child progress") };
}

const dateFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "Asia/Colombo" });
const dateTimeFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Colombo" });

export default async function ChildPage({ params }: PageProps<"/parent/children/[studentId]">) {
  const { studentId } = await params;
  if (!UUID_RE.test(studentId)) notFound();
  return (
    <RolePortal roles={["PARENT"]} navRole="PARENT" path={`/parent/children/${studentId}`} navPath="/parent" title="Progress">
      {async (user) => {
  const { t } = await getT();
        await connection();
        // Returns null unless this parent has an approved link to the student.
        const child = await getChildOverview(db, user, studentId);
        if (!child) notFound();
        const results = (await listResultsForStudent(db, user, studentId)) ?? [];
        const active = child.courses.filter((c) => c.hasAccess);
        const done = active.reduce((n, c) => n + c.completed, 0);
        const total = active.reduce((n, c) => n + c.totalLessons, 0);
        return (
          <div className="flex flex-col gap-6">
            <Link href="/parent" className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-brand-700 hover:underline">
              <ArrowLeft className="size-4" aria-hidden="true" />
              {t("All children")}
            </Link>
            <header>
              <h2 className="text-2xl">{child.name}</h2>
              <p className="text-ink-600">{[child.grade ? t(child.grade) : null, child.studentCode].filter(Boolean).join(" · ")}</p>
            </header>
            {child.accountStatus === "PENDING" && <Alert tone="info" title={t("Your child’s registration is still waiting for the academy’s approval.")} />}
            {child.accountStatus === "SUSPENDED" && <Alert tone="warning" title={t("Your child’s account is paused. Please contact the academy.")} />}

            <div className="grid gap-4 sm:grid-cols-3">
              <Stat emptyLabel={t("No data yet")} label={t("Courses with access")} value={active.length} icon={BookOpen} />
              <Stat emptyLabel={t("No data yet")} label={t("Lessons completed")} value={total ? t("{a} of {b}", { a: done, b: total }) : null} icon={CheckCircle2} hint={total ? t("Across current courses.") : undefined} />
              <Stat emptyLabel={t("No data yet")} label={t("Completed in the last 14 days")} value={child.completedLast14Days} icon={Eye} />
            </div>

            <Card>
              <CardHeader>
                <CardTitle>{t("Courses")}</CardTitle>
              </CardHeader>
              <CardBody>
                {child.courses.length === 0 ? (
                  <p className="text-ink-600">{t("{name} hasn’t joined a course yet.", { name: child.name.split(" ")[0] })}</p>
                ) : (
                  <ul className="flex flex-col gap-5">
                    {child.courses.map((c) => (
                      <li key={c.id} className="flex flex-col gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-ink-900">{c.title}</span>
                          <EnrolmentBadge status={c.status} />
                          {c.endsAt && c.hasAccess && <span className="text-xs text-ink-500">{t("access until {when}", { when: dateFmt.format(c.endsAt) })}</span>}
                        </div>
                        {c.totalLessons > 0 ? (
                          <Progress value={Math.round((c.completed / c.totalLessons) * 100)} label={t("{done} of {total} lessons complete", { done: c.completed, total: c.totalLessons })} className="max-w-xl" />
                        ) : (
                          <p className="text-sm text-ink-500">{t("No lessons published yet.")}</p>
                        )}
                        <p className="text-xs text-ink-500">{c.lastActive ? t("Last studied {when}", { when: dateTimeFmt.format(c.lastActive) }) : t("Not started")}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t("Recent study (last 14 days)")}</CardTitle>
              </CardHeader>
              <CardBody>
                {child.recent.length === 0 ? (
                  <EmptyState icon={Eye} title={t("No lessons opened recently")} description={t("Lessons your child opens or completes will show here.")} />
                ) : (
                  <ul className="flex flex-col gap-2">
                    {child.recent.map((r, i) => (
                      <li key={i} className="flex flex-wrap items-baseline gap-x-2 text-sm">
                        <span className="text-ink-500 tabular-nums">{dateTimeFmt.format(r.at)}</span>
                        <span className="font-medium text-ink-900">{r.lesson}</span>
                        <span className="text-ink-500">{r.course}</span>
                        {r.completed && <span className="font-semibold text-success-700">{t("Completed")}</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </CardBody>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>{t("Quiz results")}</CardTitle>
              </CardHeader>
              <CardBody>
                {results.length === 0 ? (
                  <EmptyState icon={ClipboardCheck} title={t("No quizzes taken yet")} description={t("Marks from quizzes and exams your child submits will show here.")} />
                ) : (
                  <ul className="flex flex-col divide-y divide-ink-100">
                    {results.map((r) => (
                      <li key={r.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2.5 text-sm">
                        <Link href={`/parent/attempts/${r.id}`} className="font-semibold text-ink-900 hover:text-brand-700">
                          {r.assessment?.title}
                        </Link>
                        <span className="text-ink-500">{r.assessment?.course.title}</span>
                        <span className="font-semibold text-ink-900 tabular-nums">{Math.round(Number(r.percent ?? 0))}%</span>
                        {r.assessment?.passPercent != null && (
                          <span className={Number(r.percent ?? 0) >= r.assessment.passPercent ? "font-semibold text-success-700" : "text-warning-700"}>
                            {Number(r.percent ?? 0) >= r.assessment.passPercent ? t("Passed") : t("Pass mark {n}%", { n: r.assessment.passPercent })}
                          </span>
                        )}
                        {r.submittedAt && <span className="text-ink-500 tabular-nums">{dateTimeFmt.format(r.submittedAt)}</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </CardBody>
            </Card>
            <p className="text-sm text-ink-500">{t("Attendance and payments will appear here as those parts of the platform open.")}</p>
          </div>
        );
      }}
    </RolePortal>
  );
}
