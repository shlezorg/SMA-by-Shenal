import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { QuestionForm } from "@/components/assessments/question-form";
import { RolePortal } from "@/components/layout/role-portal";
import { db } from "@/lib/db";
import { listCourseTopics } from "@/modules/assessments/questions";
import { getCourseForStaff } from "@/modules/teaching/content";
import { loadOr404, UUID_RE } from "@/modules/teaching/page-helpers";
import { TEACHING_ROLES } from "@/modules/teaching/roles";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "New question" };

export default async function NewQuestionPage({ params, searchParams }: PageProps<"/teacher/courses/[courseId]/questions/new">) {
  const { courseId } = await params;
  if (!UUID_RE.test(courseId)) notFound();
  const sp = await searchParams;
  const topic = typeof sp.topic === "string" && UUID_RE.test(sp.topic) ? sp.topic : "";
  return (
    <RolePortal roles={TEACHING_ROLES} navRole="TEACHER" path={`/teacher/courses/${courseId}/questions/new`} navPath="/teacher" title="New question">
      {async (user) => {
        const course = await loadOr404(() => getCourseForStaff(db, user, courseId));
        const topics = await listCourseTopics(db, user, courseId);
        return (
          <div className="flex max-w-5xl flex-col gap-6">
            <Link href={`/teacher/courses/${courseId}/questions`} className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-brand-700 hover:underline">
              <ArrowLeft className="size-4" aria-hidden="true" />
              Question bank: {course.title}
            </Link>
            <QuestionForm
              courseId={courseId}
              topics={topics}
              values={{
                type: "MCQ_SINGLE",
                topicId: topic,
                stem: "",
                explanation: "",
                difficulty: "MEDIUM",
                marks: "1",
                options: [],
                trueFalseAnswer: "",
                numericAnswer: "",
                tolerance: "0",
                expressionAnswer: "",
              }}
            />
          </div>
        );
      }}
    </RolePortal>
  );
}
