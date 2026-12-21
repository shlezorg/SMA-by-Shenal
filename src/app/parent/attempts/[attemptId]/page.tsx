import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AttemptReview } from "@/components/assessments/attempt-review";
import { RolePortal } from "@/components/layout/role-portal";
import { db } from "@/lib/db";
import { getAttemptResult } from "@/modules/assessments/attempts";
import { UUID_RE } from "@/modules/teaching/page-helpers";
import { getT } from "@/i18n/server";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Quiz result") };
}

export default async function ParentAttemptPage({ params }: PageProps<"/parent/attempts/[attemptId]">) {
  const { attemptId } = await params;
  if (!UUID_RE.test(attemptId)) notFound();
  return (
    <RolePortal roles={["PARENT"]} navRole="PARENT" path={`/parent/attempts/${attemptId}`} navPath="/parent" title="Quiz result">
      {async (user) => {
        // Null unless this parent has an approved link to the student.
        const r = await getAttemptResult(db, user, attemptId);
        if (!r || r.inProgress) notFound();
        return (
          <div className="flex max-w-4xl flex-col gap-6">
            <Link href={`/parent/children/${r.student.id}`} className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-brand-700 hover:underline">
              <ArrowLeft className="size-4" aria-hidden="true" />
              {r.student.name}
            </Link>
            <AttemptReview r={r} showStudent />
          </div>
        );
      }}
    </RolePortal>
  );
}
