import type { Metadata } from "next";
import { Card, CardBody } from "@/components/ui/card";
import { getT } from "@/i18n/server";
import { ForgotForm } from "./forgot-form";

/** Rendered per request: reads the language cookie. */
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Reset your password") };
}

export default async function ForgotPasswordPage() {
  const { t } = await getT();
  return (
    <Card>
      <CardBody className="flex flex-col gap-6 sm:p-8">
        <div>
          <h1 className="text-2xl">{t("Reset your password")}</h1>
          <p className="mt-1 text-ink-500">{t("Enter the email you log in with and we’ll send you a reset link.")}</p>
        </div>
        <ForgotForm />
      </CardBody>
    </Card>
  );
}
