import Link from "next/link";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/cn";
import { safeInternalLink } from "@/modules/notifications";
import { getT } from "@/i18n/server";

const dateFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Colombo" });

export interface NotificationItem {
  id: string;
  title: string;
  body: string | null;
  link: string | null;
  readAt: Date | null;
  createdAt: Date;
}

/** The signed-in person's own notifications, with "mark read" forms. */
export async function NotificationList({ items, markRead, emptyText }: { items: NotificationItem[]; markRead: (form: FormData) => Promise<void>; emptyText: string }) {
  const { t } = await getT();
  if (items.length === 0) return <EmptyState icon={Bell} title={t("No notifications")} description={emptyText} />;
  const unread = items.some((n) => !n.readAt);
  return (
    <div className="flex flex-col gap-4">
      {unread && (
        <form action={markRead} className="self-end">
          <Button type="submit" variant="ghost" size="sm">
            {t("Mark all as read")}
          </Button>
        </form>
      )}
      <ul className="flex flex-col gap-3">
        {items.map((n) => {
          const link = safeInternalLink(n.link);
          return (
            <li
              key={n.id}
              className={cn(
                "flex flex-wrap items-start justify-between gap-3 rounded-[var(--radius-card)] border bg-white p-4",
                n.readAt ? "border-ink-200" : "border-brand-300 bg-brand-50/40",
              )}
            >
              <div className="flex flex-col gap-1">
                <p className="font-semibold text-ink-900">
                  {!n.readAt && <span className="mr-2 inline-block size-2 rounded-full bg-brand-600 align-middle" aria-label={t("Unread")} />}
                  {n.title}
                </p>
                {n.body && <p className="text-sm text-ink-600">{n.body}</p>}
                <p className="text-xs text-ink-500">{dateFmt.format(n.createdAt)}</p>
              </div>
              <div className="flex items-center gap-2">
                {link && (
                  <Link href={link} className="text-sm font-semibold text-brand-700 hover:underline">
                    {t("Open")}
                  </Link>
                )}
                {!n.readAt && (
                  <form action={markRead}>
                    <input type="hidden" name="id" value={n.id} />
                    <Button type="submit" variant="ghost" size="sm">
                      {t("Mark read")}
                    </Button>
                  </form>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
