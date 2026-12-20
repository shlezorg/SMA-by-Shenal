import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AttemptReview } from "@/components/assessments/attempt-review";
import { RolePortal } from "@/components/layout/role-portal";
import { Alert } from "@/components/ui/alert";
import { db } from "@/lib/db";
import { getAttemptResult } from "@/modules/assessments/attempts";
import { UUID_RE } from "@/modules/teaching/page-helpers";
import { TEACHING_ROLES } from "@/modules/teaching/roles";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "Attempt" };

export default async function TeacherAttemptPage({ params }: PageProps<"/teacher/attempts/[attemptId]">) {
  const { attemptId } = await params;
  if (!UUID_RE.test(attemptId)) notFound();
  return (
    <RolePortal roles={TEACHING_ROLES} navRole="TEACHER" path={`/teacher/attempts/${attemptId}`} navPath="/teacher" title="Attempt">
      {async (user) => {
        const r = await getAttemptResult(db, user, attemptId);
        if (!r) notFound();
        if (r.inProgress) return <Alert tone="info" title="This attempt is still in progress." />;
        return (
          <div className="flex max-w-4xl flex-col gap-6">
            <Link href={`/teacher/assessments/${r.assessment.id}`} className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-brand-700 hover:underline">
              <ArrowLeft className="size-4" aria-hidden="true" />
              Quiz results
            </Link>
            <AttemptReview r={r} showStudent />
          </div>
        );
      }}
    </RolePortal>
  );
}
