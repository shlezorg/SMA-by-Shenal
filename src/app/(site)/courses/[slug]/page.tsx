import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, Clock, PlayCircle } from "lucide-react";
import { Container } from "@/components/layout/container";
import { PlanCard } from "@/components/site/plan-card";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { db } from "@/lib/db";
import { getPublishedCourse, listActivePlans, MEDIUM_LABEL } from "@/modules/public/catalogue";
import { getT } from "@/i18n/server";

/** Rendered per request: the language comes from the visitor's cookie. */
export const instant = false;

export async function generateMetadata({ params }: PageProps<"/courses/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const course = await getPublishedCourse(db, slug);
  if (!course) notFound();
  return {
    title: `${course.title} (${course.grade.name})`,
    description: course.summary ?? `${course.grade.name} maths course, ${MEDIUM_LABEL[course.medium].toLowerCase()}.`,
  };
}

export default function CoursePage({ params }: PageProps<"/courses/[slug]">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse bg-ink-50" aria-hidden="true" />}>
      <Course params={params} />
    </Suspense>
  );
}

function minutes(sec: number | null, t: (text: string, vars?: Record<string, string | number>) => string) {
  if (!sec) return null;
  return t("{n} min", { n: Math.max(1, Math.round(sec / 60)) });
}

async function Course({ params }: { params: PageProps<"/courses/[slug]">["params"] }) {
  const { t } = await getT();
  const { slug } = await params;
  const course = await getPublishedCourse(db, slug);
  if (!course) notFound();
  const plans = await listActivePlans(db, { courseId: course.id });
  const lessonCount = course.subjects.reduce(
    (n, s) => n + s.topics.reduce((m, tp) => m + tp.lessons.length, 0),
    0,
  );

  return (
    <>
      <section className="border-b border-ink-100 bg-brand-50/60">
        <Container className="flex flex-col gap-4 py-10 sm:py-14">
          <Link href="/courses" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline">
            <ArrowLeft className="size-4" aria-hidden="true" />
            {t("All courses")}
          </Link>
          <div className="flex flex-wrap gap-2">
            <Badge>{course.grade.name}</Badge>
            <Badge tone="neutral">{MEDIUM_LABEL[course.medium]}</Badge>
            {course.isFree && <Badge tone="success">{t("Free")}</Badge>}
          </div>
          <h1 className="max-w-3xl text-3xl leading-tight sm:text-4xl">{course.title}</h1>
          {course.summary && <p className="max-w-2xl text-lg leading-relaxed text-ink-600">{course.summary}</p>}
          <div className="flex flex-wrap gap-3 pt-2">
            <ButtonLink href="/register">{t("Create an account to join")}</ButtonLink>
            <ButtonLink href="/contact?topic=ENROLMENT" variant="secondary">
              {t("Ask about this course")}
            </ButtonLink>
          </div>
          <p className="text-sm text-ink-600">
            {t("Already registered?")}{" "}
            <Link href={`/student/courses/${course.slug}`} className="font-semibold text-brand-700 underline underline-offset-4">
              {t("Open this course in your student portal")}
            </Link>
          </p>
        </Container>
      </section>

      <Container className="grid gap-10 py-10 sm:py-14 lg:grid-cols-[1fr_20rem]">
        <div className="flex flex-col gap-8">
          {course.description && (
            <section aria-labelledby="about-course" className="flex flex-col gap-3">
              <h2 id="about-course" className="text-xl">{t("About this course")}</h2>
              <p className="leading-relaxed whitespace-pre-line text-ink-700">{course.description}</p>
            </section>
          )}

          <section aria-labelledby="outline" className="flex flex-col gap-4">
            <h2 id="outline" className="text-xl">
              {t("Course outline")}
              {lessonCount > 0 && (
                <span className="ml-2 text-base font-medium text-ink-500">
                  {lessonCount === 1 ? t("1 lesson") : t("{n} lessons", { n: lessonCount })}
                </span>
              )}
            </h2>
            {course.subjects.length === 0 ? (
              <p className="text-ink-600">{t("The outline will be published with the first lessons.")}</p>
            ) : (
              <ol className="flex flex-col gap-4">
                {course.subjects.map((s) => (
                  <li key={s.id} className="rounded-[var(--radius-card)] border border-ink-200 bg-white">
                    <h3 className="border-b border-ink-100 px-5 py-3.5 font-bold text-ink-900">{s.title}</h3>
                    <ol className="divide-y divide-ink-100">
                      {s.topics.map((tp) => (
                        <li key={tp.id} className="px-5 py-3">
                          <p className="font-semibold text-ink-800">{tp.title}</p>
                          {tp.lessons.length > 0 && (
                            <ul className="mt-2 flex flex-col gap-1.5">
                              {tp.lessons.map((l) => (
                                <li key={l.id} className="flex items-center gap-2 text-sm text-ink-600">
                                  <PlayCircle className="size-4 shrink-0 text-ink-400" aria-hidden="true" />
                                  <span className="flex-1">{l.title}</span>
                                  {l.isPreview && <Badge tone="success">{t("Free preview")}</Badge>}
                                  {minutes(l.durationSec, t) && (
                                    <span className="flex items-center gap-1 text-xs text-ink-500">
                                      <Clock className="size-3.5" aria-hidden="true" />
                                      {minutes(l.durationSec, t)}
                                    </span>
                                  )}
                                </li>
                              ))}
                            </ul>
                          )}
                        </li>
                      ))}
                    </ol>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        <aside aria-labelledby="fees-heading" className="flex flex-col gap-4">
          <h2 id="fees-heading" className="text-xl">{t("Fees")}</h2>
          {course.isFree ? (
            <p className="text-ink-600">{t("This course is free for registered students.")}</p>
          ) : plans.length === 0 ? (
            <p className="text-ink-600">
              {t("Fees for this course have not been published yet.")}{" "}
              <Link href="/contact?topic=FEES" className="font-semibold text-brand-700 underline underline-offset-4">
                {t("Ask the academy")}
              </Link>
              .
            </p>
          ) : (
            plans.map((p) => <PlanCard key={p.id} plan={p} />)
          )}
        </aside>
      </Container>
    </>
  );
}
