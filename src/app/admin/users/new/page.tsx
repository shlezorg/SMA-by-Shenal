import type { Metadata } from "next";
import { Flash } from "@/components/admin/flash";
import { RolePortal } from "@/components/layout/role-portal";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { hasPermission } from "@/lib/auth/permissions";
import { emailConfigured } from "@/lib/email";
import { Alert } from "@/components/ui/alert";
import { ADMIN_PORTAL_ROLES } from "@/modules/admin/roles";
import { createStaffAction } from "../../actions";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "Add staff member" };

export default async function NewStaffPage({ searchParams }: PageProps<"/admin/users/new">) {
  const sp = await searchParams;
  return (
    <RolePortal roles={ADMIN_PORTAL_ROLES} navRole="ACADEMY_ADMIN" path="/admin/users/new" navPath="/admin/users" title="Add staff member">
      {(viewer) => (
        <div className="flex max-w-xl flex-col gap-6">
          <Flash error={sp.error} />
          <p className="text-ink-600">
            The new account is active straight away. The person gets an email with a one-hour link to choose their own
            password; you never see or set it. Students and parents register themselves.
          </p>
          {!emailConfigured() && (
            <Alert tone="warning" title="Email isn’t set up on this site yet">
              The account will be created, but the password email can’t be sent until Gmail (SMTP_USER and SMTP_PASSWORD) or Resend is set up in Vercel.
            </Alert>
          )}
          <form action={createStaffAction} className="flex flex-col gap-4">
            <input type="hidden" name="back" value="/admin/users/new" />
            <Field label="Full name" required>
              {(p) => <Input {...p} name="name" minLength={2} maxLength={120} autoComplete="off" />}
            </Field>
            <Field label="Email" required>
              {(p) => <Input {...p} name="email" type="email" maxLength={200} autoComplete="off" />}
            </Field>
            <Field label="Role" required>
              {(p) => (
                <Select {...p} name="role" defaultValue="TEACHER">
                  <option value="TEACHER">Teacher</option>
                  {hasPermission(viewer, "roles.manage") && <option value="ACADEMY_ADMIN">Academy administrator</option>}
                </Select>
              )}
            </Field>
            <Button type="submit" className="self-start">
              Create account and email a password link
            </Button>
          </form>
        </div>
      )}
    </RolePortal>
  );
}
