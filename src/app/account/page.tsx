import type { Metadata } from "next";
import { LanguageSwitch } from "@/components/layout/language-switch";
import { Logo } from "@/components/layout/logo";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { roleLabel } from "@/config/navigation";
import { homeFor, requireUser } from "@/lib/auth/viewer";
import { db } from "@/lib/db";
import { signOutAction } from "./actions";
import { getT } from "@/i18n/server";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Your account") };
}

const statusText = {
  PENDING: { tone: "warning", label: "Awaiting approval" },
  ACTIVE: { tone: "success", label: "Active" },
  SUSPENDED: { tone: "danger", label: "Suspended" },
  DEACTIVATED: { tone: "neutral", label: "Closed" },
} as const;

export default async function AccountPage({ searchParams }: PageProps<"/account">) {
  const { t } = await getT();
  const user = await requireUser("/account");
  const sp = await searchParams;
  const profile = await db.studentProfile.findUnique({
    where: { userId: user.id },
    select: { studentCode: true, medium: true, grade: { select: { name: true } } },
  });
  const status = statusText[user.status];
  const home = homeFor(user);

  return (
    <main className="flex flex-1 flex-col items-center bg-ink-50 px-4 py-10">
      <div className="flex w-full max-w-xl flex-col gap-6">
        <div className="flex items-center justify-between gap-3">
          <Logo />
          <LanguageSwitch />
        </div>

        {sp.registered === "parent" && (
          <Alert tone="success" title={t("Parent account created")}>
            {t("The academy will check your details against your child’s registration and link the accounts. You’ll get a notification when it’s done.")}
          </Alert>
        )}
        {sp.registered === "1" && (
          <Alert tone="success" title={t("Registration received")}>
            {t("The academy will review it and activate the account. You can log in to check the status at any time.")}
          </Alert>
        )}
        {sp.denied === "1" && <Alert tone="danger" title={t("That area is not available for your account.")} />}
        {user.status === "PENDING" && !sp.registered && (
          <Alert tone="warning" title={t("Your account is awaiting approval")}>
            {t("The academy reviews new registrations before giving access to classes.")}
          </Alert>
        )}
        {user.status === "SUSPENDED" && (
          <Alert tone="danger" title={t("This account is suspended")}>{t("Please contact the academy.")}</Alert>
        )}

        <Card>
          <CardHeader>
            <CardTitle>{user.name}</CardTitle>
          </CardHeader>
          <CardBody>
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-sm">
              <dt className="text-ink-500">{t("Email")}</dt>
              <dd className="break-all">{user.email}</dd>
              <dt className="text-ink-500">{t("Status")}</dt>
              <dd>
                <Badge tone={status.tone}>{t(status.label)}</Badge>
              </dd>
              <dt className="text-ink-500">{t("Role")}</dt>
              <dd>{user.roles.length ? user.roles.map((r) => t(roleLabel[r])).join(", ") : t("None")}</dd>
              {profile && (
                <>
                  <dt className="text-ink-500">{t("Student code")}</dt>
                  <dd className="font-mono">{profile.studentCode}</dd>
                  <dt className="text-ink-500">{t("Grade")}</dt>
                  <dd>
                    {profile.grade?.name ? t(profile.grade.name) : t("Not set")}
                    {profile.medium && `, ${profile.medium === "SINHALA" ? t("Sinhala medium") : t("English medium")}`}
                  </dd>
                </>
              )}
            </dl>
          </CardBody>
        </Card>

        <div className="flex flex-wrap gap-3">
          {home !== "/account" && <ButtonLink href={home}>{t("Go to dashboard")}</ButtonLink>}
          <form action={signOutAction}>
            <Button type="submit" variant="secondary">
              {t("Log out")}
            </Button>
          </form>
        </div>
      </div>
    </main>
  );
}
