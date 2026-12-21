import type { Metadata } from "next";
import { RolePortal } from "@/components/layout/role-portal";
import { NotificationList } from "@/components/notifications/notification-list";
import { db } from "@/lib/db";
import { listNotifications } from "@/modules/notifications";
import { markNotificationsReadAction } from "../actions";
import { getT } from "@/i18n/server";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Notifications") };
}

export default function NotificationsPage() {
  return (
    <RolePortal roles={["STUDENT"]} navRole="STUDENT" path="/student/notifications" title="Notifications">
      {async (user) => {
        const { t } = await getT();
        return (
          <NotificationList items={await listNotifications(db, user)} markRead={markNotificationsReadAction} emptyText={t("Updates about your account and courses will appear here.")} />
        );
      }}
    </RolePortal>
  );
}
