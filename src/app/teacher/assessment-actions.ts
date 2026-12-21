"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z, ZodError } from "zod";
import { getCurrentUser } from "@/lib/auth/viewer";
import { db } from "@/lib/db";
import * as assessments from "@/modules/assessments/assessments";
import { AssessmentError } from "@/modules/assessments/errors";
import { generateQuestions } from "@/modules/assessments/ai-generate";
import * as questions from "@/modules/assessments/questions";

// Forms send only IDs and text; every module function re-checks that the
// signed-in user teaches the course that owns the record.

const uuid = z.string().uuid();
const str = (form: FormData, key: string) => {
  const v = form.get(key);
  return typeof v === "string" ? v : "";
};
const id = (form: FormData, key = "id") => uuid.parse(form.get(key));
const backTo = (form: FormData) => {
  const b = str(form, "back");
  return /^\/teacher\/[\w/-]*$/.test(b) ? b : "/teacher";
};

function messageOf(e: unknown): string | null {
  if (e instanceof AssessmentError) return e.message;
  if (e instanceof ZodError) return e.issues[0]?.message ?? "Please check the form.";
  return null;
}

function refresh() {
  revalidatePath("/teacher", "layout");
  revalidatePath("/student", "layout");
}

async function run(form: FormData, fn: (viewer: Awaited<ReturnType<typeof getCurrentUser>>) => Promise<unknown>, ok?: string) {
  const back = backTo(form);
  let to = back;
  try {
    await fn(await getCurrentUser());
    if (ok) to = `${back}?ok=${ok}`;
  } catch (e) {
    const error = messageOf(e);
    if (!error) throw e;
    to = `${back}?error=${encodeURIComponent(error.slice(0, 200))}`;
  }
  refresh();
  redirect(to);
}

// ---------------------------------------------------------------------------
// Questions
// ---------------------------------------------------------------------------

export interface QuestionFormState {
  error: string | null;
}

function questionInput(form: FormData): questions.QuestionInput {
  let options: unknown = [];
  try {
    options = JSON.parse(str(form, "options") || "[]");
  } catch {
    options = [];
  }
  return {
    type: str(form, "type") as questions.QuestionInput["type"],
    topicId: str(form, "topicId"),
    stem: str(form, "stem"),
    explanation: str(form, "explanation"),
    difficulty: str(form, "difficulty") as questions.QuestionInput["difficulty"],
    marks: str(form, "marks"),
    options: options as questions.QuestionInput["options"],
    trueFalseAnswer: (str(form, "trueFalseAnswer") || undefined) as questions.QuestionInput["trueFalseAnswer"],
    numericAnswer: str(form, "numericAnswer"),
    tolerance: str(form, "tolerance") || undefined,
    expressionAnswer: str(form, "expressionAnswer"),
  };
}

/** Create or edit a question; used with useActionState so nothing typed is lost on an error. */
export async function saveQuestionAction(_prev: QuestionFormState, form: FormData): Promise<QuestionFormState> {
  const courseId = uuid.parse(form.get("courseId"));
  const questionId = str(form, "questionId");
  const publish = str(form, "intent") === "publish";
  try {
    const viewer = await getCurrentUser();
    if (questionId) await questions.updateQuestion(db, viewer, uuid.parse(questionId), questionInput(form), publish);
    else await questions.createQuestion(db, viewer, courseId, questionInput(form), publish);
  } catch (e) {
    const error = messageOf(e);
    if (!error) throw e;
    return { error };
  }
  refresh();
  redirect(`/teacher/courses/${courseId}/questions?ok=${questionId ? "question-saved" : "question-added"}`);
}

/** Asks the AI for draft questions; they arrive as DRAFTS for the teacher to read. */
export async function generateQuestionsAction(form: FormData) {
  const courseId = uuid.parse(form.get("courseId"));
  const back = `/teacher/courses/${courseId}/questions`;
  let to: string;
  try {
    const r = await generateQuestions(db, await getCurrentUser(), courseId, {
      topicId: str(form, "topicId"),
      count: str(form, "count"),
      difficulty: str(form, "difficulty") as "EASY",
      focus: str(form, "focus"),
    });
    to = `${back}?ok=ai-generated&saved=${r.saved}&rejected=${r.rejected}&status=DRAFT`;
  } catch (e) {
    const error = messageOf(e);
    if (!error) throw e;
    to = `${back}?error=${encodeURIComponent(error.slice(0, 200))}`;
  }
  refresh();
  redirect(to);
}

export async function setQuestionStatusAction(form: FormData) {
  const status = z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).parse(form.get("status"));
  await run(form, (v) => questions.setQuestionStatus(db, v, id(form), status));
}
export async function duplicateQuestionAction(form: FormData) {
  const viewer = await getCurrentUser();
  let copy: { id: string } | null = null;
  try {
    copy = await questions.duplicateQuestion(db, viewer, id(form));
  } catch (e) {
    const error = messageOf(e);
    if (!error) throw e;
    redirect(`${backTo(form)}?error=${encodeURIComponent(error)}`);
  }
  refresh();
  redirect(`/teacher/questions/${copy!.id}?ok=copied`);
}
export async function deleteQuestionAction(form: FormData) {
  await run(form, (v) => questions.deleteQuestion(db, v, id(form)), "question-deleted");
}

// ---------------------------------------------------------------------------
// Quizzes
// ---------------------------------------------------------------------------

export interface AssessmentFormState {
  error: string | null;
  saved?: boolean;
}

function assessmentInput(form: FormData): assessments.AssessmentInput {
  return {
    title: str(form, "title"),
    instructions: str(form, "instructions"),
    type: str(form, "type") as assessments.AssessmentInput["type"],
    topicId: str(form, "topicId"),
    timeLimitMin: str(form, "timeLimitMin"),
    opensAt: str(form, "opensAt"),
    closesAt: str(form, "closesAt"),
    maxAttempts: str(form, "maxAttempts"),
    passPercent: str(form, "passPercent"),
    answerRelease: str(form, "answerRelease") as assessments.AssessmentInput["answerRelease"],
    shuffleQuestions: form.get("shuffleQuestions") === "on",
    shuffleOptions: form.get("shuffleOptions") === "on",
  };
}

export async function saveAssessmentAction(_prev: AssessmentFormState, form: FormData): Promise<AssessmentFormState> {
  const assessmentId = str(form, "assessmentId");
  let createdId: string | null = null;
  try {
    const viewer = await getCurrentUser();
    if (assessmentId) await assessments.updateAssessment(db, viewer, uuid.parse(assessmentId), assessmentInput(form));
    else createdId = (await assessments.createAssessment(db, viewer, uuid.parse(form.get("courseId")), assessmentInput(form))).id;
  } catch (e) {
    const error = messageOf(e);
    if (!error) throw e;
    return { error };
  }
  refresh();
  if (createdId) redirect(`/teacher/assessments/${createdId}?ok=created`);
  return { error: null, saved: true };
}

export async function setAssessmentQuestionsAction(form: FormData) {
  const ids = form.getAll("questionIds").map((x) => uuid.parse(x));
  await run(form, (v) => assessments.setAssessmentQuestions(db, v, id(form), ids), "questions-saved");
}
export async function setAssessmentStatusAction(form: FormData) {
  const status = z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).parse(form.get("status"));
  await run(form, (v) => assessments.setAssessmentStatus(db, v, id(form), status), `quiz-${status.toLowerCase()}`);
}
export async function deleteAssessmentAction(form: FormData) {
  const courseId = id(form, "courseId");
  try {
    await assessments.deleteAssessment(db, await getCurrentUser(), id(form));
  } catch (e) {
    const error = messageOf(e);
    if (!error) throw e;
    redirect(`${backTo(form)}?error=${encodeURIComponent(error)}`);
  }
  refresh();
  redirect(`/teacher/courses/${courseId}/assessments?ok=quiz-deleted`);
}
