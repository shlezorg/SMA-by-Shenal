import type { Metadata } from "next";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Card, CardBody } from "@/components/ui/card";
import { ResetForm } from "./reset-form";
import { getT } from "@/i18n/server";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Choose a new password") };
}

export default async function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  const sp = await searchParams;
  const { t } = await getT();
  const token = typeof sp.token === "string" ? sp.token : null;
  const invalid = sp.error === "INVALID_TOKEN" || !token;
  return (
    <Card>
      <CardBody className="flex flex-col gap-6 sm:p-8">
        <h1 className="text-2xl">{t("Choose a new password")}</h1>
        {invalid ? (
          <Alert tone="danger" title={t("This reset link is invalid or has expired.")}>
            <Link href="/forgot-password" className="font-semibold underline">
              {t("Request a new link")}
            </Link>
          </Alert>
        ) : (
          <ResetForm token={token} />
        )}
      </CardBody>
    </Card>
  );
}
