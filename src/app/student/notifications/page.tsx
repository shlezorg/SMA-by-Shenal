import type { Metadata } from "next";
import { RolePortal } from "@/components/layout/role-portal";
import { NotificationList } from "@/components/notifications/notification-list";
import { db } from "@/lib/db";
import { listNotifications } from "@/modules/notifications";
import { markNotificationsReadAction } from "../actions";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "Notifications" };

export default function NotificationsPage() {
  return (
    <RolePortal roles={["STUDENT"]} navRole="STUDENT" path="/student/notifications" title="Notifications">
      {async (user) => (
        <NotificationList items={await listNotifications(db, user)} markRead={markNotificationsReadAction} emptyText="Updates about your account and courses will appear here." />
      )}
    </RolePortal>
  );
}
