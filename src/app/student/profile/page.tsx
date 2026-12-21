import type { Metadata } from "next";
import { RolePortal } from "@/components/layout/role-portal";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { db } from "@/lib/db";
import { relationshipLabel } from "@/modules/accounts/relationships";
import { MEDIUM_LABEL } from "@/modules/public/catalogue";
import { getT } from "@/i18n/server";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Profile") };
}

async function Row({ label, value }: { label: string; value: string | null | undefined }) {
  const { t } = await getT();
  return (
    <div className="grid gap-1 py-2.5 sm:grid-cols-[12rem_1fr]">
      <dt className="text-sm text-ink-500">{label}</dt>
      <dd className="font-medium text-ink-900">{value || t("Not given")}</dd>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <RolePortal roles={["STUDENT"]} navRole="STUDENT" path="/student/profile" title="Profile">
      {async (user) => {
  const { t } = await getT();
        // Only the signed-in student's own profile is ever read here.
        const p = await db.studentProfile.findUnique({
          where: { userId: user.id },
          select: {
            studentCode: true,
            medium: true,
            school: true,
            guardianName: true,
            guardianPhone: true,
            guardianEmail: true,
            grade: { select: { name: true } },
          },
        });
        // Parent accounts the academy has approved to see this student's progress.
        const parents = await db.parentStudentLink.findMany({
          where: { studentId: user.id, status: "ACTIVE" },
          orderBy: { createdAt: "asc" },
          select: { id: true, relationship: true, parent: { select: { name: true } } },
        });
        return (
          <div className="flex max-w-3xl flex-col gap-6">
            <Card>
              <CardHeader>
                <CardTitle>{t("Student")}</CardTitle>
              </CardHeader>
              <CardBody>
                <dl className="divide-y divide-ink-100">
                  <Row label={t("Name")} value={user.name} />
                  <Row label={t("Email")} value={user.email} />
                  <Row label={t("Student code")} value={p?.studentCode} />
                  <Row label={t("Grade")} value={p?.grade?.name ? t(p.grade.name) : null} />
                  <Row label={t("Medium")} value={p?.medium ? t(MEDIUM_LABEL[p.medium]) : null} />
                  <Row label={t("School")} value={p?.school} />
                </dl>
              </CardBody>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>{t("Parent or guardian")}</CardTitle>
              </CardHeader>
              <CardBody>
                <dl className="divide-y divide-ink-100">
                  <Row label={t("Name")} value={p?.guardianName} />
                  <Row label={t("Phone")} value={p?.guardianPhone} />
                  <Row label={t("Email")} value={p?.guardianEmail} />
                </dl>
              </CardBody>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>{t("Who can see your progress")}</CardTitle>
              </CardHeader>
              <CardBody className="flex flex-col gap-2">
                {parents.length === 0 ? (
                  <p className="text-ink-600">{t("No parent account is linked to you. Your teachers and the academy can see your progress.")}</p>
                ) : (
                  <>
                    <p className="text-ink-600">{t("Besides your teachers and the academy, these parent accounts can see your courses and progress:")}</p>
                    <ul className="flex flex-col gap-1">
                      {parents.map((l) => (
                        <li key={l.id} className="font-medium text-ink-900">
                          {l.parent.name} <span className="font-normal text-ink-500">({t(relationshipLabel(l.relationship))})</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </CardBody>
            </Card>
            <p className="text-sm text-ink-600">
              {t("To change your grade, medium or guardian details, contact the academy so your courses stay correct.")}
            </p>
            <div className="flex flex-wrap gap-3">
              <ButtonLink href="/contact?topic=GENERAL" variant="secondary" size="sm">{t("Contact the academy")}</ButtonLink>
              <ButtonLink href="/account" variant="ghost" size="sm">{t("Account and password")}</ButtonLink>
            </div>
          </div>
        );
      }}
    </RolePortal>
  );
}
