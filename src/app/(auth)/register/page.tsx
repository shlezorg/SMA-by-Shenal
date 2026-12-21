import type { Metadata } from "next";
import Link from "next/link";
import { Card, CardBody } from "@/components/ui/card";
import { db } from "@/lib/db";
import { RegisterForm } from "./register-form";
import { getT } from "@/i18n/server";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "Register" };

export default async function RegisterPage() {
  const { t } = await getT();
  const grades = await db.grade.findMany({
    where: { isActive: true },
    orderBy: { level: "asc" },
    select: { level: true, name: true },
  });
  return (
    <Card>
      <CardBody className="flex flex-col gap-6 sm:p-8">
        <div>
          <h1 className="text-2xl">{t("Register a student")}</h1>
          <p className="mt-1 text-ink-500">
            {t("A parent or guardian should fill this in with the student. The academy reviews every registration before the account is activated.")}
          </p>
          <p className="mt-2 text-sm text-ink-500">
            {t("Parent of a registered student?")}{" "}
            <Link href="/register/parent" className="font-semibold text-brand-700 hover:underline">
              {t("Create a parent account")}
            </Link>
          </p>
        </div>
        <RegisterForm grades={grades} />
      </CardBody>
    </Card>
  );
}
