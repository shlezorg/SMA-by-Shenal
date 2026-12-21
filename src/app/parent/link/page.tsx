import type { Metadata } from "next";
import { RolePortal } from "@/components/layout/role-portal";
import { LinkChildForm } from "./link-form";
import { getT } from "@/i18n/server";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Link a child") };
}

export default async function LinkChildPage() {
  const { t } = await getT();
  return (
    <RolePortal roles={["PARENT"]} navRole="PARENT" path="/parent/link" title="Link a child">
      {() => (
        <div className="flex flex-col gap-4">
          <p className="max-w-2xl text-ink-600">
            {t("Add another child who studies at the academy. The academy confirms every request before you can see anything about the child.")}
          </p>
          <LinkChildForm />
        </div>
      )}
    </RolePortal>
  );
}
