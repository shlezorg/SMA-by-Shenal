import { z } from "zod";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { ForbiddenError, requirePermission, type Viewer } from "@/lib/auth/permissions";
import { canManageCourse } from "@/lib/auth/scope";
import { AssessmentError, AssessmentNotFoundError } from "./errors";
import { AUTO_MARKED } from "./marking";
import { MathInputError, numericValue, parseAnswer } from "./math";

/**
 * The question bank. Questions belong to a topic of a course; teachers manage
 * the questions of courses they teach, admins all of them. A question that has
 * been answered in an attempt is locked so past results keep their meaning:
 * make a copy to change it.
 */

type Db = PrismaClient;

export const QUESTION_TYPE_LABEL: Record<(typeof AUTO_MARKED)[number], string> = {
  MCQ_SINGLE: "Multiple choice (one answer)",
  MCQ_MULTI: "Multiple choice (several answers)",
  TRUE_FALSE: "True or false",
  NUMERIC: "Number answer",
  EXPRESSION: "Maths expression",
};

async function assertCourse(db: Db, viewer: Viewer | null, courseId: string): Promise<Viewer> {
  requirePermission(viewer, "questionBank.manage");
  if (!(await canManageCourse(db, viewer, courseId))) throw new ForbiddenError("You do not teach this course.");
  return viewer;
}

async function courseOfQuestion(db: Db, id: string) {
  const q = await db.question.findUnique({ where: { id }, select: { topic: { select: { subject: { select: { courseId: true } } } } } });
  if (!q) throw new AssessmentNotFoundError("Question not found.");
  return q.topic.subject.courseId;
}

const option = z.object({ content: z.string().trim().min(1, "Options can't be empty.").max(500), isCorrect: z.boolean() });

export const questionSchema = z
  .object({
    type: z.enum(AUTO_MARKED),
    topicId: z.string().uuid("Choose a topic."),
    stem: z.string().trim().min(3, "Write the question.").max(4000),
    explanation: z.string().trim().max(4000).optional().transform((v) => v || null),
    difficulty: z.enum(["EASY", "MEDIUM", "HARD", "CHALLENGE"]),
    marks: z.coerce.number().min(0.5, "At least 0.5 marks.").max(100, "At most 100 marks."),
    options: z.array(option).max(8, "Use at most 8 options.").default([]),
    trueFalseAnswer: z.enum(["true", "false"]).optional(),
    numericAnswer: z.string().trim().max(60).optional(),
    tolerance: z.coerce.number().min(0).max(1e6).optional(),
    expressionAnswer: z.string().trim().max(200).optional(),
  })
  .superRefine((v, ctx) => {
    const correct = v.options.filter((o) => o.isCorrect).length;
    if (v.type === "MCQ_SINGLE" || v.type === "MCQ_MULTI") {
      if (v.options.length < 2) ctx.addIssue({ code: "custom", path: ["options"], message: "Add at least 2 options." });
      if (v.type === "MCQ_SINGLE" && correct !== 1) ctx.addIssue({ code: "custom", path: ["options"], message: "Mark exactly one option as correct." });
      if (v.type === "MCQ_MULTI" && correct < 1) ctx.addIssue({ code: "custom", path: ["options"], message: "Mark at least one option as correct." });
    }
    if (v.type === "TRUE_FALSE" && !v.trueFalseAnswer) ctx.addIssue({ code: "custom", path: ["trueFalseAnswer"], message: "Choose True or False." });
    if (v.type === "NUMERIC") {
      try {
        numericValue(v.numericAnswer ?? "");
      } catch (e) {
        ctx.addIssue({ code: "custom", path: ["numericAnswer"], message: e instanceof MathInputError ? `Answer: ${e.message}` : "Enter the answer as a number." });
      }
    }
    if (v.type === "EXPRESSION") {
      try {
        parseAnswer(v.expressionAnswer ?? "");
      } catch (e) {
        ctx.addIssue({ code: "custom", path: ["expressionAnswer"], message: e instanceof MathInputError ? `Answer: ${e.message}` : "Enter the answer expression." });
      }
    }
  });
export type QuestionInput = z.input<typeof questionSchema>;

/** Turns validated form data into the stored answer key and options. */
export function toRecord(v: z.infer<typeof questionSchema>) {
  let options: { content: string; isCorrect: boolean }[] = [];
  let answerSpec: Prisma.InputJsonValue | undefined;
  switch (v.type) {
    case "MCQ_SINGLE":
    case "MCQ_MULTI":
      options = v.options;
      break;
    case "TRUE_FALSE":
      options = [
        { content: "True", isCorrect: v.trueFalseAnswer === "true" },
        { content: "False", isCorrect: v.trueFalseAnswer === "false" },
      ];
      break;
    case "NUMERIC":
      answerSpec = { value: numericValue(v.numericAnswer!), tolerance: v.tolerance ?? 0, display: v.numericAnswer! };
      break;
    case "EXPRESSION":
      answerSpec = { expression: v.expressionAnswer! };
      break;
  }
  return { options, answerSpec };
}

async function assertTopicInCourse(db: Db, topicId: string, courseId: string) {
  const t = await db.topic.findUnique({ where: { id: topicId }, select: { subject: { select: { courseId: true } } } });
  if (!t || t.subject.courseId !== courseId) throw new AssessmentError("Choose a topic from this course.");
}

export async function createQuestion(db: Db, viewer: Viewer | null, courseId: string, input: QuestionInput, publish = false) {
  const v = await assertCourse(db, viewer, courseId);
  const d = questionSchema.parse(input);
  await assertTopicInCourse(db, d.topicId, courseId);
  const course = await db.course.findUniqueOrThrow({ where: { id: courseId }, select: { gradeId: true, medium: true } });
  const { options, answerSpec } = toRecord(d);
  return db.$transaction(async (tx) => {
    const q = await tx.question.create({
      data: {
        type: d.type,
        stem: d.stem,
        explanation: d.explanation,
        difficulty: d.difficulty,
        marks: d.marks,
        topicId: d.topicId,
        gradeId: course.gradeId,
        medium: course.medium,
        answerSpec,
        status: publish ? "PUBLISHED" : "DRAFT",
        createdById: v.id,
        options: { create: options.map((o, i) => ({ ...o, sortOrder: i })) },
      },
      select: { id: true },
    });
    await tx.auditLog.create({ data: { actorId: v.id, action: "question.create", entityType: "question", entityId: q.id } });
    return q;
  });
}

async function assertNotInLiveQuiz(db: Db, questionId: string) {
  const live = await db.assessmentQuestion.count({ where: { questionId, assessment: { status: "PUBLISHED" } } });
  if (live > 0) throw new AssessmentError("This question is in a published quiz. Unpublish the quiz first.");
}

async function timesAnswered(db: Db, questionId: string) {
  return db.attemptQuestion.count({ where: { questionId } });
}

export async function updateQuestion(db: Db, viewer: Viewer | null, questionId: string, input: QuestionInput, publish?: boolean) {
  const courseId = await courseOfQuestion(db, questionId);
  const v = await assertCourse(db, viewer, courseId);
  if ((await timesAnswered(db, questionId)) > 0) {
    throw new AssessmentError("Students have already answered this question, so it can't be changed. Make a copy and edit that.");
  }
  const d = questionSchema.parse(input);
  await assertTopicInCourse(db, d.topicId, courseId);
  if (publish === false) await assertNotInLiveQuiz(db, questionId);
  const { options, answerSpec } = toRecord(d);
  await db.$transaction(async (tx) => {
    await tx.questionOption.deleteMany({ where: { questionId } });
    await tx.question.update({
      where: { id: questionId },
      data: {
        type: d.type,
        stem: d.stem,
        explanation: d.explanation,
        difficulty: d.difficulty,
        marks: d.marks,
        topicId: d.topicId,
        answerSpec: answerSpec ?? Prisma.DbNull,
        ...(publish === undefined ? {} : { status: publish ? "PUBLISHED" : "DRAFT" }),
        version: { increment: 1 },
        options: { create: options.map((o, i) => ({ ...o, sortOrder: i })) },
      },
    });
    await tx.auditLog.create({ data: { actorId: v.id, action: "question.update", entityType: "question", entityId: questionId } });
  });
}

export async function setQuestionStatus(db: Db, viewer: Viewer | null, questionId: string, status: "DRAFT" | "PUBLISHED" | "ARCHIVED") {
  const courseId = await courseOfQuestion(db, questionId);
  const v = await assertCourse(db, viewer, courseId);
  if (status !== "PUBLISHED") await assertNotInLiveQuiz(db, questionId);
  await db.question.update({ where: { id: questionId }, data: { status } });
  await db.auditLog.create({ data: { actorId: v.id, action: `question.${status.toLowerCase()}`, entityType: "question", entityId: questionId } });
}

export async function duplicateQuestion(db: Db, viewer: Viewer | null, questionId: string) {
  const courseId = await courseOfQuestion(db, questionId);
  const v = await assertCourse(db, viewer, courseId);
  const q = await db.question.findUniqueOrThrow({ where: { id: questionId }, include: { options: { orderBy: { sortOrder: "asc" } } } });
  return db.question.create({
    data: {
      type: q.type,
      stem: q.stem,
      explanation: q.explanation,
      difficulty: q.difficulty,
      marks: q.marks,
      topicId: q.topicId,
      gradeId: q.gradeId,
      medium: q.medium,
      answerSpec: q.answerSpec ?? undefined,
      createdById: v.id,
      options: { create: q.options.map((o) => ({ content: o.content, isCorrect: o.isCorrect, sortOrder: o.sortOrder })) },
    },
    select: { id: true },
  });
}

export async function deleteQuestion(db: Db, viewer: Viewer | null, questionId: string) {
  const courseId = await courseOfQuestion(db, questionId);
  const v = await assertCourse(db, viewer, courseId);
  const used = await db.assessmentQuestion.count({ where: { questionId } });
  if (used > 0 || (await timesAnswered(db, questionId)) > 0) {
    throw new AssessmentError("This question is used in a quiz, so it can't be deleted. Archive it instead.");
  }
  await db.$transaction([
    db.question.delete({ where: { id: questionId } }),
    db.auditLog.create({ data: { actorId: v.id, action: "question.delete", entityType: "question", entityId: questionId } }),
  ]);
}

export async function listQuestions(db: Db, viewer: Viewer | null, courseId: string, filter: { topicId?: string; status?: "DRAFT" | "PUBLISHED" | "ARCHIVED" } = {}) {
  await assertCourse(db, viewer, courseId);
  return db.question.findMany({
    where: { topic: { subject: { courseId } }, ...(filter.topicId ? { topicId: filter.topicId } : {}), ...(filter.status ? { status: filter.status } : { status: { not: "ARCHIVED" } }) },
    orderBy: [{ topic: { subject: { sortOrder: "asc" } } }, { topic: { sortOrder: "asc" } }, { createdAt: "asc" }],
    select: {
      id: true,
      type: true,
      stem: true,
      difficulty: true,
      marks: true,
      status: true,
      topic: { select: { id: true, title: true } },
      _count: { select: { assessments: true, served: true } },
    },
  });
}

/** Topics of a course, for pickers. */
export async function listCourseTopics(db: Db, viewer: Viewer | null, courseId: string) {
  await assertCourse(db, viewer, courseId);
  return db.topic.findMany({
    where: { subject: { courseId } },
    orderBy: [{ subject: { sortOrder: "asc" } }, { sortOrder: "asc" }],
    select: { id: true, title: true, subject: { select: { title: true } } },
  });
}

export async function getQuestionForEdit(db: Db, viewer: Viewer | null, questionId: string) {
  const courseId = await courseOfQuestion(db, questionId);
  await assertCourse(db, viewer, courseId);
  const q = await db.question.findUniqueOrThrow({
    where: { id: questionId },
    include: { options: { orderBy: { sortOrder: "asc" } }, _count: { select: { served: true, assessments: true } } },
  });
  return { ...q, courseId, locked: q._count.served > 0 };
}
