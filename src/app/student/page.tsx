import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Bell, BookOpen, Clock, PlayCircle } from "lucide-react";
import { RolePortal } from "@/components/layout/role-portal";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Progress } from "@/components/ui/progress";
import { db } from "@/lib/db";
import { continueLearning } from "@/modules/learning/lessons";
import { listMyCourses } from "@/modules/learning/enrolment";
import { unreadCount } from "@/modules/notifications";
import { getT } from "@/i18n/server";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Student dashboard") };
}

export default function StudentHome() {
  return (
    <RolePortal roles={["STUDENT"]} navRole="STUDENT" path="/student" title="Dashboard">
      {async (user) => {
  const { t } = await getT();
        const [mine, resume, unread] = await Promise.all([
          listMyCourses(db, user),
          continueLearning(db, user),
          unreadCount(db, user),
        ]);
        return (
          <div className="flex flex-col gap-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xl font-semibold text-ink-900">{t("Welcome, {name}.", { name: user.name.split(" ")[0] })}</p>
              {unread > 0 && (
                <Link href="/student/notifications" className="inline-flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1.5 text-sm font-semibold text-brand-700 hover:bg-brand-100">
                  <Bell className="size-4" aria-hidden="true" />
                  {unread === 1 ? t("1 new notification") : t("{n} new notifications", { n: unread })}
                </Link>
              )}
            </div>

            {resume && (
              <Card className="border-brand-200 bg-brand-50/50">
                <CardBody className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <PlayCircle className="mt-0.5 size-6 shrink-0 text-brand-600" aria-hidden="true" />
                    <div>
                      <p className="text-sm font-medium text-brand-700">{t("Continue learning")}</p>
                      <p className="font-bold text-ink-900">{resume.title}</p>
                      <p className="text-sm text-ink-600">{resume.courseTitle}</p>
                    </div>
                  </div>
                  <ButtonLink href={`/student/lessons/${resume.lessonId}`}>
                    {t("Resume")}
                    <ArrowRight aria-hidden="true" />
                  </ButtonLink>
                </CardBody>
              </Card>
            )}

            <section aria-labelledby="my-courses" className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h2 id="my-courses" className="text-lg">{t("My courses")}</h2>
                <Link href="/student/courses" className="text-sm font-semibold text-brand-700 hover:underline">
                  {t("Find courses")}
                </Link>
              </div>
              {mine.active.length === 0 && mine.pending.length === 0 ? (
                <EmptyState
                  icon={BookOpen}
                  title={t("You’re not in a course yet")}
                  description={t("Choose a course for your grade to start learning.")}
                  action={<ButtonLink href="/student/courses" size="sm">{t("Find a course")}</ButtonLink>}
                />
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  {mine.active.map((e) => (
                    <Link key={e.id} href={`/student/courses/${e.course.slug}`} className="group">
                      <Card className="h-full transition-colors group-hover:border-brand-300">
                        <CardBody className="flex h-full flex-col gap-3">
                          <Badge className="self-start">{t(e.course.grade.name)}</Badge>
                          <p className="font-bold text-ink-900">{e.course.title}</p>
                          <Progress
                            className="mt-auto"
                            value={e.percent}
                            label={t("{done} of {total} lessons", { done: e.completedLessons, total: e.totalLessons })}
                          />
                        </CardBody>
                      </Card>
                    </Link>
                  ))}
                  {mine.pending.map((e) => (
                    <Card key={e.id} className="border-dashed">
                      <CardBody className="flex flex-col gap-2">
                        <Badge tone="warning" className="self-start">
                          <Clock className="size-3.5" aria-hidden="true" />
                          {t("Waiting for approval")}
                        </Badge>
                        <p className="font-bold text-ink-900">{e.course.title}</p>
                        <p className="text-sm text-ink-600">{t("The academy will confirm your place. You’ll get a notification.")}</p>
                      </CardBody>
                    </Card>
                  ))}
                </div>
              )}
            </section>
          </div>
        );
      }}
    </RolePortal>
  );
}
