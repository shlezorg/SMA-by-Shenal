import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AssessmentForm } from "@/components/assessments/assessment-form";
import { RolePortal } from "@/components/layout/role-portal";
import { db } from "@/lib/db";
import { listCourseTopics } from "@/modules/assessments/questions";
import { getCourseForStaff } from "@/modules/teaching/content";
import { loadOr404, UUID_RE } from "@/modules/teaching/page-helpers";
import { TEACHING_ROLES } from "@/modules/teaching/roles";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "New quiz" };

export default async function NewQuizPage({ params }: PageProps<"/teacher/courses/[courseId]/assessments/new">) {
  const { courseId } = await params;
  if (!UUID_RE.test(courseId)) notFound();
  return (
    <RolePortal roles={TEACHING_ROLES} navRole="TEACHER" path={`/teacher/courses/${courseId}/assessments/new`} navPath="/teacher" title="New quiz">
      {async (user) => {
        const course = await loadOr404(() => getCourseForStaff(db, user, courseId));
        const topics = await listCourseTopics(db, user, courseId);
        return (
          <div className="flex max-w-3xl flex-col gap-6">
            <Link href={`/teacher/courses/${courseId}/assessments`} className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-brand-700 hover:underline">
              <ArrowLeft className="size-4" aria-hidden="true" />
              Quizzes: {course.title}
            </Link>
            <AssessmentForm
              courseId={courseId}
              topics={topics}
              values={{
                title: "",
                instructions: "",
                type: "QUIZ",
                topicId: "",
                timeLimitMin: "",
                opensAt: "",
                closesAt: "",
                maxAttempts: "1",
                passPercent: "",
                answerRelease: "AFTER_SUBMIT",
                shuffleQuestions: true,
                shuffleOptions: true,
              }}
            />
          </div>
        );
      }}
    </RolePortal>
  );
}
