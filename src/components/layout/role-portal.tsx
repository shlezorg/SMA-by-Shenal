import type { ReactNode } from "react";
import type { RoleName } from "@/generated/prisma/enums";
import { signOutAction } from "@/app/account/actions";
import { Button } from "@/components/ui/button";
import { portalNav, roleLabel } from "@/config/navigation";
import { requireRole, type CurrentUser } from "@/lib/auth/viewer";
import { getT } from "@/i18n/server";
import { Lang } from "@/i18n/provider";
import { LanguageSwitch } from "./language-switch";
import { PortalShell } from "./portal-shell";

/**
 * Checks the signed-in user's status and role on the server, then renders the
 * portal frame. Every portal page uses this, so access is enforced per page,
 * not just hidden in navigation.
 */
export async function RolePortal({
  roles,
  navRole,
  path,
  navPath,
  title,
  children,
}: {
  roles: RoleName[];
  /** Which role's sidebar to show. */
  navRole: RoleName;
  path: string;
  /** Path used to highlight the sidebar entry, when it differs from the URL (e.g. lessons under "My courses"). */
  navPath?: string;
  title: string;
  children: (user: CurrentUser) => ReactNode;
}) {
  const user = await requireRole(roles, path);
  const { t } = await getT();
  const shownRole = user.roles.includes(navRole) ? navRole : roles.find((r) => user.roles.includes(r))!;
  return (
    <PortalShell
      nav={portalNav[shownRole].map((i) => ({ ...i, label: t(i.label) }))}
      user={{ name: user.name, roleLabel: t(roleLabel[shownRole]), image: user.image }}
      title={t(title)}
      currentPath={navPath}
      actions={
        <>
          <LanguageSwitch />
          <form action={signOutAction}>
            <Button type="submit" variant="ghost" size="sm">
              {t("Log out")}
            </Button>
          </form>
        </>
      }
    >
      <Lang>{children(user)}</Lang>
    </PortalShell>
  );
}
