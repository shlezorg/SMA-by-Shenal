import type { Metadata } from "next";
import { RolePortal } from "@/components/layout/role-portal";
import { NotificationList } from "@/components/notifications/notification-list";
import { db } from "@/lib/db";
import { listNotifications } from "@/modules/notifications";
import { markParentNotificationsReadAction } from "../actions";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "Notifications" };

export default function ParentNotificationsPage() {
  return (
    <RolePortal roles={["PARENT"]} navRole="PARENT" path="/parent/notifications" title="Notifications">
      {async (user) => (
        <NotificationList items={await listNotifications(db, user)} markRead={markParentNotificationsReadAction} emptyText="Updates about your account and your children’s links will appear here." />
      )}
    </RolePortal>
  );
}
