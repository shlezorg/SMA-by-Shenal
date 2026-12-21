import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CalendarDays, Video } from "lucide-react";
import { Container } from "@/components/layout/container";
import { PageIntro } from "@/components/site/page-intro";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { site } from "@/config/site";
import { db } from "@/lib/db";
import { listUpcomingClasses, MEDIUM_LABEL } from "@/modules/public/catalogue";
import { getT } from "@/i18n/server";

/** Rendered per request: the language comes from the visitor's cookie. */
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return {
    title: t("Live class timetable"),
    description: t("Upcoming live maths classes at SMA by Shenal, in Sri Lanka time."),
  };
}

const DAYS = 14;
const dayFmt = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: site.timeZone });
const dayKey = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: site.timeZone });
const timeFmt = new Intl.DateTimeFormat("en-GB", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: site.timeZone });

export default async function TimetablePage() {
  const { t } = await getT();
  return (
    <>
      <PageIntro eyebrow="Timetable" title={t("Live classes")}>
        {t("Classes in the next {days} days, in Sri Lanka time. Enrolled students get the join link in their student portal shortly before each class starts.", { days: DAYS })}
      </PageIntro>
      <Container className="py-10 sm:py-14">
        <Suspense fallback={<div className="h-64 animate-pulse rounded-[var(--radius-card)] bg-ink-100" aria-hidden="true" />}>
          <Schedule />
        </Suspense>
      </Container>
    </>
  );
}

async function Schedule() {
  const { t } = await getT();
  await connection();
  const classes = await listUpcomingClasses(db, new Date(), DAYS);
  if (classes.length === 0) {
    return (
      <EmptyState
        icon={CalendarDays}
        title={t("No live classes are scheduled yet")}
        description={t("Scheduled classes appear here automatically. Check back soon, or contact the academy to ask about class times.")}
      />
    );
  }

  const byDay = new Map<string, typeof classes>();
  for (const c of classes) {
    const k = dayKey.format(c.startsAt);
    byDay.set(k, [...(byDay.get(k) ?? []), c]);
  }

  return (
    <div className="flex flex-col gap-8">
      {[...byDay.values()].map((day) => (
        <section key={dayKey.format(day[0]!.startsAt)} className="flex flex-col gap-3">
          <h2 className="text-lg font-bold">{dayFmt.format(day[0]!.startsAt)}</h2>
          <ul className="flex flex-col gap-3">
            {day.map((c) => (
              <li
                key={c.id}
                className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-ink-200 bg-white p-4 sm:flex-row sm:items-center sm:gap-6"
              >
                <p className="w-44 shrink-0 font-semibold text-ink-900 tabular-nums">
                  {timeFmt.format(c.startsAt)} – {timeFmt.format(c.endsAt)}
                </p>
                <div className="flex flex-1 flex-col gap-1">
                  <p className="font-semibold text-ink-900">{c.title}</p>
                  <Link href={`/courses/${c.course.slug}`} className="text-sm text-brand-700 hover:underline">
                    {c.course.title}
                  </Link>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge>{c.course.grade.name}</Badge>
                  <Badge tone="neutral">{MEDIUM_LABEL[c.course.medium]}</Badge>
                  {c.status === "LIVE" && (
                    <Badge tone="danger">
                      <Video className="size-3.5" aria-hidden="true" />
                      {t("Live now")}
                    </Badge>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
