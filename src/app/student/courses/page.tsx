import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, Search } from "lucide-react";
import { RolePortal } from "@/components/layout/role-portal";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Progress } from "@/components/ui/progress";
import { db } from "@/lib/db";
import { listJoinableCourses, listMyCourses } from "@/modules/learning/enrolment";
import { MEDIUM_LABEL } from "@/modules/public/catalogue";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "My courses" };

export default function StudentCoursesPage({ searchParams }: PageProps<"/student/courses">) {
  return (
    <RolePortal roles={["STUDENT"]} navRole="STUDENT" path="/student/courses" title="My courses">
      {async (user) => {
        const allGrades = (await searchParams).all === "1";
        const [mine, joinable] = await Promise.all([listMyCourses(db, user), listJoinableCourses(db, user, { allGrades })]);
        return (
          <div className="flex flex-col gap-10">
            <section aria-labelledby="enrolled" className="flex flex-col gap-3">
              <h2 id="enrolled" className="text-lg">Enrolled</h2>
              {mine.active.length === 0 && mine.pending.length === 0 ? (
                <EmptyState icon={BookOpen} title="No courses yet" description="Join a course below to start learning." />
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  {mine.active.map((e) => (
                    <Link key={e.id} href={`/student/courses/${e.course.slug}`} className="group">
                      <Card className="h-full transition-colors group-hover:border-brand-300">
                        <CardBody className="flex h-full flex-col gap-3">
                          <div className="flex flex-wrap gap-2">
                            <Badge>{e.course.grade.name}</Badge>
                            <Badge tone="neutral">{MEDIUM_LABEL[e.course.medium]}</Badge>
                          </div>
                          <p className="font-bold text-ink-900">{e.course.title}</p>
                          <Progress className="mt-auto" value={e.percent} label={`${e.completedLessons} of ${e.totalLessons} lessons`} />
                        </CardBody>
                      </Card>
                    </Link>
                  ))}
                  {mine.pending.map((e) => (
                    <Link key={e.id} href={`/student/courses/${e.course.slug}`}>
                      <Card className="h-full border-dashed">
                        <CardBody className="flex flex-col gap-2">
                          <Badge tone="warning" className="self-start">Waiting for approval</Badge>
                          <p className="font-bold text-ink-900">{e.course.title}</p>
                        </CardBody>
                      </Card>
                    </Link>
                  ))}
                </div>
              )}
            </section>

            <section aria-labelledby="join" className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="join" className="text-lg">{allGrades ? "All courses you can join" : "Courses for your grade"}</h2>
                <Link href={allGrades ? "/student/courses" : "/student/courses?all=1"} className="text-sm font-semibold text-brand-700 hover:underline">
                  {allGrades ? "Show only my grade" : "Show all grades"}
                </Link>
              </div>
              {joinable.length === 0 ? (
                <EmptyState
                  icon={Search}
                  title="No other courses are open right now"
                  description={allGrades ? "New courses appear here when the academy publishes them." : "Try showing all grades, or check back later."}
                />
              ) : (
                <ul className="grid gap-4 sm:grid-cols-2">
                  {joinable.map((c) => (
                    <li key={c.id}>
                      <Card className="h-full">
                        <CardBody className="flex h-full flex-col gap-3">
                          <div className="flex flex-wrap gap-2">
                            <Badge>{c.grade.name}</Badge>
                            <Badge tone="neutral">{MEDIUM_LABEL[c.medium]}</Badge>
                            {c.isFree && <Badge tone="success">Free</Badge>}
                          </div>
                          <p className="font-bold text-ink-900">{c.title}</p>
                          {c.summary && <p className="line-clamp-2 text-sm text-ink-600">{c.summary}</p>}
                          <ButtonLink href={`/student/courses/${c.slug}`} variant="secondary" size="sm" className="mt-auto self-start">
                            View course
                          </ButtonLink>
                        </CardBody>
                      </Card>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        );
      }}
    </RolePortal>
  );
}
