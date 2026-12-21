import type { Metadata } from "next";
import Link from "next/link";
import { Bookmark } from "lucide-react";
import { RolePortal } from "@/components/layout/role-portal";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { db } from "@/lib/db";
import { listBookmarks } from "@/modules/learning/lessons";
import { setBookmarkAction } from "../actions";
import { getT } from "@/i18n/server";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Bookmarks") };
}

export default function BookmarksPage() {
  return (
    <RolePortal roles={["STUDENT"]} navRole="STUDENT" path="/student/bookmarks" title="Bookmarks">
      {async (user) => {
  const { t } = await getT();
        const items = await listBookmarks(db, user);
        if (items.length === 0) {
          return (
            <EmptyState
              icon={Bookmark}
              title={t("No bookmarks yet")}
              description={t("Use the Bookmark button on any lesson to keep it here for revision.")}
            />
          );
        }
        return (
          <ul className="flex flex-col divide-y divide-ink-100 rounded-[var(--radius-card)] border border-ink-200 bg-white">
            {items.map((b) => (
              <li key={b.lessonId} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                <div>
                  <Link href={`/student/lessons/${b.lessonId}`} className="font-semibold text-ink-900 hover:text-brand-700">
                    {b.title}
                  </Link>
                  <p className="text-sm text-ink-600">
                    {b.course.title} · {b.topicTitle}
                  </p>
                </div>
                <form action={setBookmarkAction}>
                  <input type="hidden" name="lessonId" value={b.lessonId} />
                  <input type="hidden" name="on" value="0" />
                  <Button type="submit" variant="ghost" size="sm">{t("Remove")}</Button>
                </form>
              </li>
            ))}
          </ul>
        );
      }}
    </RolePortal>
  );
}
