import type { Metadata } from "next";
import Link from "next/link";
import { Bell } from "lucide-react";
import { RolePortal } from "@/components/layout/role-portal";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/cn";
import { db } from "@/lib/db";
import { listNotifications, safeInternalLink } from "@/modules/notifications";
import { markNotificationsReadAction } from "../actions";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "Notifications" };

const dateFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Colombo" });

export default function NotificationsPage() {
  return (
    <RolePortal roles={["STUDENT"]} navRole="STUDENT" path="/student/notifications" title="Notifications">
      {async (user) => {
        const items = await listNotifications(db, user);
        if (items.length === 0) {
          return <EmptyState icon={Bell} title="No notifications" description="Updates about your account and courses will appear here." />;
        }
        const unread = items.some((n) => !n.readAt);
        return (
          <div className="flex flex-col gap-4">
            {unread && (
              <form action={markNotificationsReadAction} className="self-end">
                <Button type="submit" variant="ghost" size="sm">Mark all as read</Button>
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
                        {!n.readAt && <span className="mr-2 inline-block size-2 rounded-full bg-brand-600 align-middle" aria-label="Unread" />}
                        {n.title}
                      </p>
                      {n.body && <p className="text-sm text-ink-600">{n.body}</p>}
                      <p className="text-xs text-ink-500">{dateFmt.format(n.createdAt)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {link && (
                        <Link href={link} className="text-sm font-semibold text-brand-700 hover:underline">
                          Open
                        </Link>
                      )}
                      {!n.readAt && (
                        <form action={markNotificationsReadAction}>
                          <input type="hidden" name="id" value={n.id} />
                          <Button type="submit" variant="ghost" size="sm">Mark read</Button>
                        </form>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      }}
    </RolePortal>
  );
}
