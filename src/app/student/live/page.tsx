import type { Metadata } from "next";
import Link from "next/link";
import { Video } from "lucide-react";
import { RolePortal } from "@/components/layout/role-portal";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { db } from "@/lib/db";
import { listMyClasses } from "@/modules/live/classes";
import { getT } from "@/i18n/server";
import { joinLiveClassAction } from "../actions";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Live classes") };
}

const dateFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "full", timeZone: "Asia/Colombo" });
const timeFmt = new Intl.DateTimeFormat("en-GB", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Colombo" });

export default async function StudentLivePage({ searchParams }: PageProps<"/student/live">) {
  const sp = await searchParams;
  return (
    <RolePortal roles={["STUDENT"]} navRole="STUDENT" path="/student/live" title="Live classes">
      {async (user) => {
        const { t } = await getT();
        const classes = await listMyClasses(db, user);
        return (
          <div className="flex max-w-3xl flex-col gap-4">
            {typeof sp.error === "string" && <Alert tone="warning" title={sp.error.slice(0, 200)} />}
            <p className="text-ink-600">{t("Classes for the courses you are in, in Sri Lanka time. The join button opens 15 minutes before each class.")}</p>
            {classes.length === 0 ? (
              <EmptyState icon={Video} title={t("No live classes coming up")} description={t("When your teacher schedules a class for one of your courses, it appears here and you get a notification.")} />
            ) : (
              <ul className="flex flex-col gap-3">
                {classes.map((c) => (
                  <li key={c.id} className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-ink-200 bg-white p-4 sm:flex-row sm:items-center">
                    <div className="flex flex-1 flex-col gap-1">
                      <p className="font-bold text-ink-900">{c.title}</p>
                      <p className="text-sm text-ink-600">
                        {dateFmt.format(c.startsAt)} · {timeFmt.format(c.startsAt)} – {timeFmt.format(c.endsAt)}
                      </p>
                      <Link href={`/student/courses/${c.course.slug}`} className="text-sm text-brand-700 hover:underline">
                        {c.course.title}
                      </Link>
                      {c.description && <p className="text-sm text-ink-600">{c.description}</p>}
                    </div>
                    <div className="flex flex-col items-start gap-2">
                      {c.status === "LIVE" && <Badge tone="danger">{t("Live now")}</Badge>}
                      {c.canJoin ? (
                        <form action={joinLiveClassAction}>
                          <input type="hidden" name="liveClassId" value={c.id} />
                          <Button type="submit">{t("Join class")}</Button>
                        </form>
                      ) : (
                        <Badge tone="neutral">{t("Join opens 15 minutes before")}</Badge>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      }}
    </RolePortal>
  );
}
