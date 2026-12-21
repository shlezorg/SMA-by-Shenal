import type { Metadata } from "next";
import Link from "next/link";
import { Card, CardBody } from "@/components/ui/card";
import { ParentRegisterForm } from "./parent-form";
import { getT } from "@/i18n/server";

/** Rendered per request: reads the language cookie. */
export const instant = false;

export const metadata: Metadata = { title: "Parent registration" };

export default async function ParentRegisterPage() {
  const { t } = await getT();
  return (
    <Card>
      <CardBody className="flex flex-col gap-6 sm:p-8">
        <div>
          <h1 className="text-2xl">{t("Create a parent account")}</h1>
          <p className="mt-1 text-ink-500">
            {t("Follow your child’s courses and progress. Your child needs to be registered first. The academy checks every request against the guardian details your child registered with before linking the accounts.")}
          </p>
          <p className="mt-2 text-sm text-ink-500">
            {t("Registering your child instead?")}{" "}
            <Link href="/register" className="font-semibold text-brand-700 hover:underline">
              {t("Register a student")}
            </Link>
          </p>
        </div>
        <ParentRegisterForm />
      </CardBody>
    </Card>
  );
}
