import { z } from "zod";
import type { PrismaClient } from "@/generated/prisma/client";
import { ForbiddenError, requirePermission, type Viewer } from "@/lib/auth/permissions";
import { canManageCourse } from "@/lib/auth/scope";
import { AssessmentError, AssessmentNotFoundError } from "./errors";
import { parseColomboLocal } from "./time";

/**
 * Quizzes and exams, managed by the course's teachers (and admins). A quiz is
 * built from published questions of its course. Once a student has started
 * it, its questions are fixed; settings like the closing time can still change.
 */

type Db = PrismaClient;

export const ASSESSMENT_TYPE_LABEL = { QUIZ: "Quiz", EXAM: "Exam", MOCK_EXAM: "Mock exam" } as const;
export const ANSWER_RELEASE_LABEL = {
  AFTER_SUBMIT: "Straight after they submit",
  AFTER_CLOSE: "After the closing time",
  NEVER: "Never (score only)",
} as const;

async function assertCourse(db: Db, viewer: Viewer | null, courseId: string): Promise<Viewer> {
  requirePermission(viewer, "assessments.manage");
  if (!(await canManageCourse(db, viewer, courseId))) throw new ForbiddenError("You do not teach this course.");
  return viewer;
}

async function load(db: Db, viewer: Viewer | null, id: string) {
  const a = await db.assessment.findUnique({ where: { id }, select: { courseId: true, status: true, _count: { select: { attempts: true } } } });
  if (!a) throw new AssessmentNotFoundError("Quiz not found.");
  const v = await assertCourse(db, viewer, a.courseId);
  return { v, a };
}

const optionalInt = (min: number, max: number, msg: string) =>
  z.preprocess((x) => (x === "" || x === null || x === undefined ? undefined : x), z.coerce.number().int(msg).min(min, msg).max(max, msg).optional());

export const assessmentSchema = z
  .object({
    title: z.string().trim().min(2, "Give the quiz a title.").max(160),
    instructions: z.string().trim().max(4000).optional().transform((v) => v || null),
    type: z.enum(["QUIZ", "EXAM", "MOCK_EXAM"]),
    topicId: z.preprocess((x) => (x === "" ? undefined : x), z.string().uuid().optional()),
    timeLimitMin: optionalInt(1, 600, "Time limit: 1 to 600 minutes."),
    opensAt: z.string().optional(),
    closesAt: z.string().optional(),
    maxAttempts: z.coerce.number().int().min(1, "Attempts: 1 to 10.").max(10, "Attempts: 1 to 10."),
    passPercent: optionalInt(1, 100, "Pass mark: 1 to 100%."),
    answerRelease: z.enum(["AFTER_SUBMIT", "AFTER_CLOSE", "NEVER"]),
    shuffleQuestions: z.boolean(),
    shuffleOptions: z.boolean(),
  })
  .transform((v, ctx) => {
    const opensAt = parseColomboLocal(v.opensAt);
    const closesAt = parseColomboLocal(v.closesAt);
    if (v.opensAt && !opensAt) ctx.addIssue({ code: "custom", path: ["opensAt"], message: "Check the opening time." });
    if (v.closesAt && !closesAt) ctx.addIssue({ code: "custom", path: ["closesAt"], message: "Check the closing time." });
    if (opensAt && closesAt && closesAt <= opensAt) ctx.addIssue({ code: "custom", path: ["closesAt"], message: "The closing time must be after the opening time." });
    if (v.answerRelease === "AFTER_CLOSE" && !closesAt) {
      ctx.addIssue({ code: "custom", path: ["answerRelease"], message: "Set a closing time to show answers after it." });
    }
    return {
      title: v.title,
      instructions: v.instructions,
      type: v.type,
      topicId: v.topicId ?? null,
      timeLimitSec: v.timeLimitMin ? v.timeLimitMin * 60 : null,
      opensAt,
      closesAt,
      maxAttempts: v.maxAttempts,
      passPercent: v.passPercent ?? null,
      answerRelease: v.answerRelease,
      shuffleQuestions: v.shuffleQuestions,
      shuffleOptions: v.shuffleOptions,
    };
  });
export type AssessmentInput = z.input<typeof assessmentSchema>;

async function assertTopic(db: Db, topicId: string | null, courseId: string) {
  if (!topicId) return;
  const t = await db.topic.findUnique({ where: { id: topicId }, select: { subject: { select: { courseId: true } } } });
  if (!t || t.subject.courseId !== courseId) throw new AssessmentError("Choose a topic from this course.");
}

export async function createAssessment(db: Db, viewer: Viewer | null, courseId: string, input: AssessmentInput) {
  const v = await assertCourse(db, viewer, courseId);
  const d = assessmentSchema.parse(input);
  await assertTopic(db, d.topicId, courseId);
  const a = await db.assessment.create({ data: { ...d, courseId, createdById: v.id }, select: { id: true } });
  await db.auditLog.create({ data: { actorId: v.id, action: "assessment.create", entityType: "assessment", entityId: a.id } });
  return a;
}

export async function updateAssessment(db: Db, viewer: Viewer | null, id: string, input: AssessmentInput) {
  const { v, a } = await load(db, viewer, id);
  const d = assessmentSchema.parse(input);
  await assertTopic(db, d.topicId, a.courseId);
  if (a._count.attempts > 0) {
    const cur = await db.assessment.findUniqueOrThrow({ where: { id }, select: { shuffleQuestions: true, shuffleOptions: true, timeLimitSec: true } });
    if (cur.timeLimitSec !== d.timeLimitSec || cur.shuffleQuestions !== d.shuffleQuestions || cur.shuffleOptions !== d.shuffleOptions) {
      throw new AssessmentError("Students have already started this quiz, so the time limit and shuffling can't change.");
    }
  }
  await db.assessment.update({ where: { id }, data: d });
  await db.auditLog.create({ data: { actorId: v.id, action: "assessment.update", entityType: "assessment", entityId: id } });
}

/** Sets the quiz's questions, in order. Only published questions of the same course. */
export async function setAssessmentQuestions(db: Db, viewer: Viewer | null, id: string, questionIds: string[]) {
  const { v, a } = await load(db, viewer, id);
  if (a._count.attempts > 0) throw new AssessmentError("Students have already started this quiz, so its questions can't change.");
  const ids = [...new Set(questionIds)];
  if (ids.length > 100) throw new AssessmentError("Use at most 100 questions.");
  const found = await db.question.findMany({ where: { id: { in: ids }, status: "PUBLISHED", topic: { subject: { courseId: a.courseId } } }, select: { id: true } });
  if (found.length !== ids.length) throw new AssessmentError("Only published questions from this course can be added.");
  await db.$transaction([
    db.assessmentQuestion.deleteMany({ where: { assessmentId: id } }),
    db.assessmentQuestion.createMany({ data: ids.map((questionId, i) => ({ assessmentId: id, questionId, sortOrder: i })) }),
    db.auditLog.create({ data: { actorId: v.id, action: "assessment.questions", entityType: "assessment", entityId: id, after: { count: ids.length } } }),
  ]);
}

export async function setAssessmentStatus(db: Db, viewer: Viewer | null, id: string, status: "DRAFT" | "PUBLISHED" | "ARCHIVED") {
  const { v } = await load(db, viewer, id);
  if (status === "PUBLISHED") {
    const qs = await db.assessmentQuestion.findMany({ where: { assessmentId: id }, select: { question: { select: { status: true } } } });
    if (qs.length === 0) throw new AssessmentError("Add at least one question before publishing.");
    if (qs.some((q) => q.question.status !== "PUBLISHED")) throw new AssessmentError("All questions must be published first.");
  }
  await db.assessment.update({ where: { id }, data: { status, ...(status === "PUBLISHED" ? { publishedAt: new Date() } : {}) } });
  await db.auditLog.create({ data: { actorId: v.id, action: `assessment.${status.toLowerCase()}`, entityType: "assessment", entityId: id } });
}

export async function deleteAssessment(db: Db, viewer: Viewer | null, id: string) {
  const { v, a } = await load(db, viewer, id);
  if (a._count.attempts > 0) throw new AssessmentError("Students have taken this quiz, so it can't be deleted. Archive it instead.");
  await db.$transaction([
    db.assessment.delete({ where: { id } }),
    db.auditLog.create({ data: { actorId: v.id, action: "assessment.delete", entityType: "assessment", entityId: id } }),
  ]);
}

export async function listAssessments(db: Db, viewer: Viewer | null, courseId: string) {
  await assertCourse(db, viewer, courseId);
  return db.assessment.findMany({
    where: { courseId },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    select: {
      id: true,
      title: true,
      type: true,
      status: true,
      opensAt: true,
      closesAt: true,
      timeLimitSec: true,
      _count: { select: { questions: true, attempts: true } },
    },
  });
}

export async function getAssessmentForStaff(db: Db, viewer: Viewer | null, id: string) {
  await load(db, viewer, id);
  return db.assessment.findUniqueOrThrow({
    where: { id },
    include: {
      course: { select: { id: true, title: true } },
      topic: { select: { id: true, title: true } },
      questions: {
        orderBy: { sortOrder: "asc" },
        select: { question: { select: { id: true, type: true, stem: true, marks: true, status: true, difficulty: true, topic: { select: { title: true } } } } },
      },
      _count: { select: { attempts: true } },
    },
  });
}

/** Each student's attempts on a quiz, for the teacher's results table. */
export async function assessmentResults(db: Db, viewer: Viewer | null, id: string) {
  await load(db, viewer, id);
  const attempts = await db.attempt.findMany({
    where: { assessmentId: id },
    orderBy: [{ studentId: "asc" }, { attemptNumber: "asc" }],
    select: {
      id: true,
      attemptNumber: true,
      status: true,
      startedAt: true,
      submittedAt: true,
      score: true,
      maxScore: true,
      percent: true,
      student: { select: { id: true, name: true, studentProfile: { select: { studentCode: true } } } },
    },
  });
  const byStudent = new Map<string, { student: (typeof attempts)[number]["student"]; attempts: typeof attempts }>();
  for (const at of attempts) {
    const row = byStudent.get(at.student.id) ?? { student: at.student, attempts: [] };
    row.attempts.push(at);
    byStudent.set(at.student.id, row);
  }
  return [...byStudent.values()]
    .map((r) => {
      const done = r.attempts.filter((x) => x.percent !== null);
      const best = done.reduce<number | null>((m, x) => (m === null || Number(x.percent) > m ? Number(x.percent) : m), null);
      return { ...r, best };
    })
    .sort((x, y) => x.student.name.localeCompare(y.student.name));
}
