import type { Metadata } from "next";
import { RolePortal } from "@/components/layout/role-portal";
import { LinkChildForm } from "./link-form";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "Link a child" };

export default function LinkChildPage() {
  return (
    <RolePortal roles={["PARENT"]} navRole="PARENT" path="/parent/link" title="Link a child">
      {() => (
        <div className="flex flex-col gap-4">
          <p className="max-w-2xl text-ink-600">
            Add another child who studies at the academy. The academy confirms every request before you can see anything
            about the child.
          </p>
          <LinkChildForm />
        </div>
      )}
    </RolePortal>
  );
}
