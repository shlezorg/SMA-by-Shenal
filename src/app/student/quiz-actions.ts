"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z, ZodError } from "zod";
import { getCurrentUser } from "@/lib/auth/viewer";
import { db } from "@/lib/db";
import { saveAnswer, startAttempt, submitAttempt } from "@/modules/assessments/attempts";
import { AssessmentError, AssessmentNotFoundError } from "@/modules/assessments/errors";

// The browser sends only IDs and the student's answer. Timing, access and
// marking are all decided on the server in src/modules/assessments/attempts.ts.

const uuid = z.string().uuid();

export async function startQuizAction(form: FormData) {
  const assessmentId = uuid.parse(form.get("assessmentId"));
  const slug = z.string().regex(/^[a-z0-9-]+$/).parse(form.get("slug"));
  let to: string;
  try {
    const { id } = await startAttempt(db, await getCurrentUser(), assessmentId);
    to = `/student/attempts/${id}`;
  } catch (e) {
    if (!(e instanceof AssessmentError || e instanceof AssessmentNotFoundError)) throw e;
    to = `/student/courses/${slug}?quizError=${encodeURIComponent(e.message)}#quizzes`;
  }
  revalidatePath("/student", "layout");
  redirect(to);
}

export type SaveResult = { ok: true } | { ok: false; error: string; finished?: boolean };

/** Saves one answer; called as the student answers, so nothing is lost if the page closes. */
export async function saveAnswerAction(attemptId: string, questionId: string, response: unknown): Promise<SaveResult> {
  try {
    await saveAnswer(db, await getCurrentUser(), uuid.parse(attemptId), uuid.parse(questionId), response);
    return { ok: true };
  } catch (e) {
    if (e instanceof AssessmentError) return { ok: false, error: e.message, finished: /submitted|Time is up/.test(e.message) };
    if (e instanceof AssessmentNotFoundError || e instanceof ZodError) return { ok: false, error: "That answer couldn't be saved." };
    throw e;
  }
}

export async function submitQuizAction(form: FormData) {
  const attemptId = uuid.parse(form.get("attemptId"));
  try {
    await submitAttempt(db, await getCurrentUser(), attemptId);
  } catch (e) {
    if (!(e instanceof AssessmentNotFoundError)) throw e;
  }
  revalidatePath("/student", "layout");
  revalidatePath("/parent", "layout");
  redirect(`/student/attempts/${attemptId}`);
}
