import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { ForbiddenError, requirePermission, type Viewer } from "@/lib/auth/permissions";
import { activeEnrolmentWhere, canManageCourse, canReadStudent, canSeeAttemptAnswers } from "@/lib/auth/scope";
import { AssessmentError, AssessmentNotFoundError } from "./errors";
import { mark, responseSchema, type AnswerResponse } from "./marking";

/**
 * Taking quizzes. Everything that decides a result happens here on the
 * server: the questions served, the deadline, and the marking. The browser
 * only ever receives question text and option text, never which is correct,
 * until the result is released.
 */

type Db = PrismaClient;
type Tx = Prisma.TransactionClient;

/** Late saves within this many seconds of the deadline still count (slow connections). */
export const GRACE_SEC = 30;

function rng(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffle<T>(items: T[], seed: number): T[] {
  const out = [...items];
  const r = rng(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

function requireStudent(viewer: Viewer | null): asserts viewer is Viewer {
  requirePermission(viewer, "learn.access");
  if (!viewer.roles.includes("STUDENT")) throw new ForbiddenError("Only students take quizzes.");
}

export type Window = "not-open" | "open" | "closed";
export function windowOf(a: { opensAt: Date | null; closesAt: Date | null }, now: Date): Window {
  if (a.opensAt && now < a.opensAt) return "not-open";
  if (a.closesAt && now >= a.closesAt) return "closed";
  return "open";
}

async function hasCourseAccess(db: Db | Tx, studentId: string, courseId: string, now: Date) {
  const e = await db.enrolment.findFirst({ where: { ...activeEnrolmentWhere(studentId, now), courseId, course: { status: "PUBLISHED" } }, select: { id: true } });
  return !!e;
}

// ---------------------------------------------------------------------------
// Marking an attempt
// ---------------------------------------------------------------------------

async function grade(tx: Tx, attemptId: string, status: "SUBMITTED" | "AUTO_SUBMITTED", now: Date) {
  const served = await tx.attemptQuestion.findMany({
    where: { attemptId },
    select: { questionId: true, marks: true, question: { select: { type: true, answerSpec: true, options: { select: { id: true, isCorrect: true } } } } },
  });
  const answers = await tx.attemptAnswer.findMany({ where: { attemptId }, select: { questionId: true, response: true } });
  let score = 0;
  let max = 0;
  for (const s of served) {
    const marks = Number(s.marks);
    max += marks;
    const a = answers.find((x) => x.questionId === s.questionId);
    if (!a) continue;
    const parsed = responseSchema.safeParse(a.response);
    const result = mark(s.question, parsed.success ? parsed.data : null);
    const awarded = result.correct ? marks : 0;
    score += awarded;
    await tx.attemptAnswer.update({
      where: { attemptId_questionId: { attemptId, questionId: s.questionId } },
      data: { isCorrect: result.correct, awardedMarks: awarded, feedback: result.note ?? null },
    });
  }
  const percent = max > 0 ? Math.round((score / max) * 10000) / 100 : 0;
  await tx.attempt.update({ where: { id: attemptId }, data: { status, submittedAt: now, gradedAt: now, score, maxScore: max, percent } });
  return { score, max, percent };
}

/** An attempt whose time ran out is submitted with whatever was saved. */
async function finaliseIfExpired(db: Db, attempt: { id: string; status: string; deadlineAt: Date | null }, now: Date) {
  if (attempt.status !== "IN_PROGRESS" || !attempt.deadlineAt) return false;
  if (now.getTime() <= attempt.deadlineAt.getTime() + GRACE_SEC * 1000) return false;
  await db.$transaction(async (tx) => {
    const cur = await tx.attempt.findUniqueOrThrow({ where: { id: attempt.id }, select: { status: true } });
    if (cur.status === "IN_PROGRESS") await grade(tx, attempt.id, "AUTO_SUBMITTED", now);
  });
  return true;
}

/** Submits every expired attempt of a student (cheap: few are ever in progress). */
async function finaliseExpiredFor(db: Db, studentId: string, now: Date) {
  const open = await db.attempt.findMany({ where: { studentId, status: "IN_PROGRESS", deadlineAt: { not: null } }, select: { id: true, status: true, deadlineAt: true } });
  for (const a of open) await finaliseIfExpired(db, a, now);
}

// ---------------------------------------------------------------------------
// The student's view
// ---------------------------------------------------------------------------

/** Published quizzes of a course the student has joined, with their attempts. */
export async function listCourseAssessmentsForStudent(db: Db, viewer: Viewer | null, courseId: string, now = new Date()) {
  requireStudent(viewer);
  if (!(await hasCourseAccess(db, viewer.id, courseId, now))) return [];
  await finaliseExpiredFor(db, viewer.id, now);
  const list = await db.assessment.findMany({
    where: { courseId, status: "PUBLISHED" },
    orderBy: [{ closesAt: { sort: "asc", nulls: "last" } }, { publishedAt: "asc" }],
    select: {
      id: true,
      title: true,
      type: true,
      opensAt: true,
      closesAt: true,
      timeLimitSec: true,
      maxAttempts: true,
      passPercent: true,
      _count: { select: { questions: true } },
      attempts: { where: { studentId: viewer.id }, orderBy: { attemptNumber: "asc" }, select: { id: true, status: true, percent: true, attemptNumber: true } },
    },
  });
  return list.map(({ attempts, ...a }) => {
    const done = attempts.filter((x) => x.status !== "IN_PROGRESS");
    const inProgress = attempts.find((x) => x.status === "IN_PROGRESS") ?? null;
    const best = done.reduce<number | null>((m, x) => (x.percent !== null && (m === null || Number(x.percent) > m) ? Number(x.percent) : m), null);
    const window = windowOf(a, now);
    return {
      ...a,
      window,
      attemptsUsed: attempts.length,
      inProgressId: inProgress?.id ?? null,
      lastAttemptId: done.at(-1)?.id ?? null,
      best,
      canStart: window === "open" && !inProgress && attempts.length < a.maxAttempts,
    };
  });
}

/** Starts (or resumes) an attempt. Returns its id. */
export async function startAttempt(db: Db, viewer: Viewer | null, assessmentId: string, now = new Date()) {
  requireStudent(viewer);
  await finaliseExpiredFor(db, viewer.id, now);
  const a = await db.assessment.findUnique({
    where: { id: assessmentId },
    select: {
      id: true,
      courseId: true,
      status: true,
      opensAt: true,
      closesAt: true,
      timeLimitSec: true,
      maxAttempts: true,
      shuffleQuestions: true,
      shuffleOptions: true,
      questions: { orderBy: { sortOrder: "asc" }, select: { questionId: true, marksOverride: true, question: { select: { marks: true, options: { orderBy: { sortOrder: "asc" }, select: { id: true } } } } } },
    },
  });
  if (!a || a.status !== "PUBLISHED" || !(await hasCourseAccess(db, viewer.id, a.courseId, now))) throw new AssessmentNotFoundError("Quiz not found.");
  const existing = await db.attempt.findMany({ where: { assessmentId, studentId: viewer.id }, select: { id: true, status: true, attemptNumber: true } });
  const resume = existing.find((x) => x.status === "IN_PROGRESS");
  if (resume) return { id: resume.id };
  const w = windowOf(a, now);
  if (w === "not-open") throw new AssessmentError("This quiz hasn't opened yet.");
  if (w === "closed") throw new AssessmentError("This quiz has closed.");
  if (existing.length >= a.maxAttempts) throw new AssessmentError("You've used all your attempts for this quiz.");
  if (a.questions.length === 0) throw new AssessmentError("This quiz has no questions yet.");

  const seed = Math.floor(Math.random() * 2 ** 31);
  const order = a.shuffleQuestions ? shuffle(a.questions, seed) : a.questions;
  const byTime = a.timeLimitSec ? new Date(now.getTime() + a.timeLimitSec * 1000) : null;
  const deadlineAt = byTime && a.closesAt ? (byTime < a.closesAt ? byTime : a.closesAt) : (byTime ?? a.closesAt);

  try {
    const attempt = await db.attempt.create({
      data: {
        mode: "ASSESSMENT",
        assessmentId,
        studentId: viewer.id,
        attemptNumber: existing.length + 1,
        seed,
        startedAt: now,
        deadlineAt,
        questions: {
          create: order.map((q, i) => ({
            questionId: q.questionId,
            position: i + 1,
            marks: q.marksOverride ?? q.question.marks,
            optionOrder: q.question.options.length
              ? (a.shuffleOptions ? shuffle(q.question.options.map((o) => o.id), seed + i + 1) : q.question.options.map((o) => o.id))
              : undefined,
          })),
        },
      },
      select: { id: true },
    });
    return attempt;
  } catch (e) {
    // Two clicks at once: the unique attempt number stops the second; resume the first.
    const again = await db.attempt.findFirst({ where: { assessmentId, studentId: viewer.id, status: "IN_PROGRESS" }, select: { id: true } });
    if (again) return again;
    throw e;
  }
}

async function ownAttempt(db: Db, viewer: Viewer | null, attemptId: string) {
  requireStudent(viewer);
  const at = await db.attempt.findUnique({ where: { id: attemptId }, select: { id: true, studentId: true, status: true, deadlineAt: true } });
  if (!at || at.studentId !== viewer.id) throw new AssessmentNotFoundError("Attempt not found.");
  return at;
}

/** The questions of an attempt in progress, without anything that reveals answers. */
export async function getAttemptToTake(db: Db, viewer: Viewer | null, attemptId: string, now = new Date()) {
  const at = await ownAttempt(db, viewer, attemptId);
  if (await finaliseIfExpired(db, at, now)) return { finished: true as const };
  if (at.status !== "IN_PROGRESS") return { finished: true as const };
  const full = await db.attempt.findUniqueOrThrow({
    where: { id: attemptId },
    select: {
      id: true,
      deadlineAt: true,
      assessment: { select: { title: true, instructions: true, course: { select: { title: true, slug: true } } } },
      questions: {
        orderBy: { position: "asc" },
        select: { position: true, marks: true, optionOrder: true, question: { select: { id: true, type: true, stem: true, options: { select: { id: true, content: true } } } } },
      },
      answers: { select: { questionId: true, response: true } },
    },
  });
  return {
    finished: false as const,
    id: full.id,
    deadlineAt: full.deadlineAt,
    title: full.assessment!.title,
    instructions: full.assessment!.instructions,
    course: full.assessment!.course,
    questions: full.questions.map((q) => {
      const order = (q.optionOrder as string[] | null) ?? q.question.options.map((o) => o.id);
      const saved = full.answers.find((x) => x.questionId === q.question.id);
      const parsed = saved ? responseSchema.safeParse(saved.response) : null;
      return {
        id: q.question.id,
        position: q.position,
        type: q.question.type,
        stem: q.question.stem,
        marks: Number(q.marks),
        options: order.map((id) => q.question.options.find((o) => o.id === id)).filter((o): o is { id: string; content: string } => !!o),
        saved: parsed?.success ? parsed.data : null,
      };
    }),
  };
}

/** Saves one answer while the attempt is open. */
export async function saveAnswer(db: Db, viewer: Viewer | null, attemptId: string, questionId: string, raw: unknown, now = new Date()) {
  const at = await ownAttempt(db, viewer, attemptId);
  if (await finaliseIfExpired(db, at, now)) throw new AssessmentError("Time is up. Your saved answers were submitted.");
  if (at.status !== "IN_PROGRESS") throw new AssessmentError("This attempt has already been submitted.");
  const response = responseSchema.parse(raw) as AnswerResponse;
  const served = await db.attemptQuestion.findUnique({
    where: { attemptId_questionId: { attemptId, questionId } },
    select: { question: { select: { type: true, options: { select: { id: true } } } } },
  });
  if (!served) throw new AssessmentNotFoundError("Question not in this attempt.");
  const ids = served.question.options.map((o) => o.id);
  const chosen = "optionId" in response ? [response.optionId] : "optionIds" in response ? response.optionIds : [];
  if (chosen.some((c) => !ids.includes(c))) throw new AssessmentError("That option isn't part of this question.");
  const t = served.question.type;
  const fits =
    (("optionId" in response) && (t === "MCQ_SINGLE" || t === "TRUE_FALSE")) ||
    (("optionIds" in response) && t === "MCQ_MULTI") ||
    (("text" in response) && (t === "NUMERIC" || t === "EXPRESSION"));
  if (!fits) throw new AssessmentError("That answer doesn't fit this question.");
  await db.attemptAnswer.upsert({
    where: { attemptId_questionId: { attemptId, questionId } },
    create: { attemptId, questionId, response, answeredAt: now },
    update: { response, answeredAt: now },
  });
}

export async function submitAttempt(db: Db, viewer: Viewer | null, attemptId: string, now = new Date()) {
  const at = await ownAttempt(db, viewer, attemptId);
  if (await finaliseIfExpired(db, at, now)) return;
  if (at.status !== "IN_PROGRESS") return;
  await db.$transaction(async (tx) => {
    const cur = await tx.attempt.findUniqueOrThrow({ where: { id: attemptId }, select: { status: true } });
    if (cur.status === "IN_PROGRESS") await grade(tx, attemptId, "SUBMITTED", now);
  });
}

// ---------------------------------------------------------------------------
// Results (student, linked parent, course staff, admins)
// ---------------------------------------------------------------------------

function describe(type: string, response: AnswerResponse | null, options: { id: string; content: string }[]): string | null {
  if (!response) return null;
  if ("optionId" in response) return options.find((o) => o.id === response.optionId)?.content ?? null;
  if ("optionIds" in response) return response.optionIds.map((id) => options.find((o) => o.id === id)?.content).filter(Boolean).join("; ") || null;
  return response.text || null;
}

function correctAnswer(q: { type: string; answerSpec: unknown; options: { content: string; isCorrect: boolean }[] }): string {
  if (q.type === "NUMERIC") {
    const s = q.answerSpec as { display?: string; value: number; tolerance?: number };
    return `${s.display ?? s.value}${s.tolerance ? ` (± ${s.tolerance})` : ""}`;
  }
  if (q.type === "EXPRESSION") return (q.answerSpec as { expression: string }).expression;
  return q.options.filter((o) => o.isCorrect).map((o) => o.content).join("; ");
}

export async function getAttemptResult(db: Db, viewer: Viewer | null, attemptId: string, now = new Date()) {
  const head = await db.attempt.findUnique({ where: { id: attemptId }, select: { id: true, studentId: true, status: true, deadlineAt: true, assessment: { select: { courseId: true } } } });
  if (!head) return null;
  const staff = head.assessment ? await canManageCourse(db, viewer, head.assessment.courseId) : false;
  if (!staff && !(await canReadStudent(db, viewer, head.studentId, now))) return null;
  await finaliseIfExpired(db, head, now);
  const at = await db.attempt.findUniqueOrThrow({
    where: { id: attemptId },
    select: {
      id: true,
      status: true,
      attemptNumber: true,
      startedAt: true,
      submittedAt: true,
      score: true,
      maxScore: true,
      percent: true,
      student: { select: { id: true, name: true } },
      assessment: { select: { id: true, title: true, passPercent: true, answerRelease: true, closesAt: true, maxAttempts: true, course: { select: { id: true, title: true, slug: true } } } },
      questions: {
        orderBy: { position: "asc" },
        select: {
          position: true,
          marks: true,
          optionOrder: true,
          question: { select: { id: true, type: true, stem: true, explanation: true, answerSpec: true, options: { select: { id: true, content: true, isCorrect: true } } } },
        },
      },
      answers: { select: { questionId: true, response: true, isCorrect: true, awardedMarks: true, feedback: true } },
    },
  });
  if (at.status === "IN_PROGRESS") return { inProgress: true as const, id: at.id, studentId: at.student.id };
  const reveal = await canSeeAttemptAnswers(db, viewer, attemptId, now);
  return {
    inProgress: false as const,
    id: at.id,
    status: at.status,
    attemptNumber: at.attemptNumber,
    startedAt: at.startedAt,
    submittedAt: at.submittedAt,
    score: Number(at.score ?? 0),
    maxScore: Number(at.maxScore ?? 0),
    percent: Number(at.percent ?? 0),
    student: at.student,
    assessment: at.assessment!,
    passed: at.assessment!.passPercent === null ? null : Number(at.percent ?? 0) >= at.assessment!.passPercent,
    reveal,
    questions: at.questions.map((q) => {
      const a = at.answers.find((x) => x.questionId === q.question.id);
      const parsed = a ? responseSchema.safeParse(a.response) : null;
      const order = (q.optionOrder as string[] | null) ?? q.question.options.map((o) => o.id);
      const options = order.map((id) => q.question.options.find((o) => o.id === id)).filter((o): o is { id: string; content: string; isCorrect: boolean } => !!o);
      return {
        position: q.position,
        type: q.question.type,
        stem: q.question.stem,
        marks: Number(q.marks),
        awarded: Number(a?.awardedMarks ?? 0),
        correct: a?.isCorrect ?? false,
        answered: !!a,
        given: describe(q.question.type, parsed?.success ? parsed.data : null, options),
        note: a?.feedback ?? null,
        ...(reveal ? { answer: correctAnswer({ ...q.question, options }), explanation: q.question.explanation } : { answer: null, explanation: null }),
      };
    }),
  };
}

/** A student's finished quiz results, newest first (for the student, parents and staff). */
export async function listResultsForStudent(db: Db, viewer: Viewer | null, studentId: string, now = new Date()) {
  if (!(await canReadStudent(db, viewer, studentId, now))) return null;
  return db.attempt.findMany({
    where: { studentId, mode: "ASSESSMENT", status: { not: "IN_PROGRESS" } },
    orderBy: { submittedAt: "desc" },
    take: 30,
    select: {
      id: true,
      attemptNumber: true,
      submittedAt: true,
      percent: true,
      score: true,
      maxScore: true,
      status: true,
      assessment: { select: { title: true, passPercent: true, course: { select: { title: true } } } },
    },
  });
}
