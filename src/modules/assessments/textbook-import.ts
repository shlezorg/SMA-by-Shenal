import { randomUUID } from "node:crypto";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { requirePermission, type Viewer } from "@/lib/auth/permissions";
import { slugify, uniqueSlug } from "@/modules/admin/academics";
import { AssessmentError } from "./errors";
import { questionSchema, toRecord, type QuestionInput } from "./questions";
import { DIFFICULTY, loadPack, type PackQuestion, type TextbookPack } from "./textbook-packs";

/**
 * Imports a textbook pack into a course: one subject per textbook part, one
 * topic per chapter, the chapter's questions (published, so they can go into
 * quizzes) and one draft quiz per chapter. Students see nothing until a
 * teacher or admin reviews and publishes the quiz (and the course).
 *
 * Safe to run again: parts, chapters, questions (same wording in the same
 * chapter) and quizzes (same title in the course) that already exist are kept
 * as they are, so edits made after an earlier import are not overwritten.
 */

type Db = PrismaClient;

const PLACEHOLDER_TOPIC = "00000000-0000-4000-8000-000000000000";

/** Turns the compact pack shape into the question form's input. */
export function toQuestionInput(q: PackQuestion, topicId = PLACEHOLDER_TOPIC): QuestionInput {
  const common = { topicId, stem: q.q, explanation: q.e, difficulty: DIFFICULTY[q.d], marks: q.m };
  switch (q.t) {
    case "mcq":
      if (q.a >= q.o.length) throw new AssessmentError(`Answer index out of range: ${q.q}`);
      return { ...common, type: "MCQ_SINGLE", options: q.o.map((content, i) => ({ content, isCorrect: i === q.a })) };
    case "multi":
      if (q.a.some((i) => i >= q.o.length)) throw new AssessmentError(`Answer index out of range: ${q.q}`);
      return { ...common, type: "MCQ_MULTI", options: q.o.map((content, i) => ({ content, isCorrect: q.a.includes(i) })) };
    case "tf":
      return { ...common, type: "TRUE_FALSE", trueFalseAnswer: q.a ? "true" : "false" };
    case "num":
      return { ...common, type: "NUMERIC", numericAnswer: q.a, tolerance: q.tol ?? 0 };
    case "expr":
      return { ...common, type: "EXPRESSION", expressionAnswer: q.a };
  }
}

/** Checks every question of a pack the same way the question form does. Returns problems, if any. */
export function validatePack(pack: TextbookPack): string[] {
  const problems: string[] = [];
  for (const part of pack.parts)
    for (const ch of part.chapters)
      ch.questions.forEach((q, i) => {
        try {
          const r = questionSchema.safeParse(toQuestionInput(q));
          if (!r.success) problems.push(`${pack.id} ch ${ch.n} q ${i + 1}: ${r.error.issues.map((x) => x.message).join("; ")}`);
        } catch (e) {
          problems.push(`${pack.id} ch ${ch.n} q ${i + 1}: ${(e as Error).message}`);
        }
      });
  return problems;
}

export const quizTitle = (c: { n: number; title: string }) => `Chapter ${c.n}: ${c.title}`;

export interface ImportResult {
  courseId: string;
  createdCourse: boolean;
  subjects: number;
  topics: number;
  questions: number;
  quizzes: number;
  skippedQuestions: number;
  skippedQuizzes: number;
}

export async function importTextbookPack(db: Db, viewer: Viewer | null, packId: string, target: { courseId: string } | { newCourse: true }): Promise<ImportResult> {
  requirePermission(viewer, "academics.manage");
  requirePermission(viewer, "questionBank.manage");
  requirePermission(viewer, "assessments.manage");
  const pack = await loadPack(packId);
  const problems = validatePack(pack);
  if (problems.length) throw new AssessmentError(`This pack has ${problems.length} invalid question(s): ${problems.slice(0, 3).join(" | ")}`);

  const grade = await db.grade.findUnique({ where: { level: pack.grade }, select: { id: true } });
  if (!grade) throw new AssessmentError(`Add Grade ${pack.grade} on the Grades page first.`);

  let courseId: string;
  let createdCourse = false;
  if ("courseId" in target) {
    const c = await db.course.findUnique({ where: { id: target.courseId }, select: { id: true, gradeId: true } });
    if (!c) throw new AssessmentError("Course not found.");
    if (c.gradeId !== grade.id) throw new AssessmentError(`Choose a Grade ${pack.grade} course for this pack.`);
    courseId = c.id;
  } else {
    const title = `${pack.title} (${pack.medium === "ENGLISH" ? "English" : "Sinhala"} medium)`;
    const c = await db.course.create({
      data: { title, slug: await uniqueSlug(db, slugify(title)), gradeId: grade.id, medium: pack.medium, status: "DRAFT" },
      select: { id: true },
    });
    courseId = c.id;
    createdCourse = true;
  }

  const r: ImportResult = { courseId, createdCourse, subjects: 0, topics: 0, questions: 0, quizzes: 0, skippedQuestions: 0, skippedQuizzes: 0 };
  const course = await db.course.findUniqueOrThrow({ where: { id: courseId }, select: { medium: true } });

  for (const [pi, part] of pack.parts.entries()) {
    let subject = await db.subject.findFirst({ where: { courseId, title: part.title }, select: { id: true } });
    if (!subject) {
      subject = await db.subject.create({ data: { courseId, title: part.title, sortOrder: pi }, select: { id: true } });
      r.subjects++;
    }
    for (const [ci, ch] of part.chapters.entries()) {
      await db.$transaction(
        async (tx) => {
          const title = `${ch.n}. ${ch.title}`;
          let topic = await tx.topic.findFirst({ where: { subjectId: subject.id, title }, select: { id: true } });
          if (!topic) {
            topic = await tx.topic.create({ data: { subjectId: subject.id, title, sortOrder: ci }, select: { id: true } });
            r.topics++;
          }
          const existing = new Map(
            (await tx.question.findMany({ where: { topicId: topic.id }, select: { id: true, stem: true } })).map((q) => [q.stem.trim(), q.id]),
          );
          const ids: string[] = [];
          const rows: Prisma.QuestionCreateManyInput[] = [];
          const optionRows: Prisma.QuestionOptionCreateManyInput[] = [];
          for (const pq of ch.questions) {
            const d = questionSchema.parse(toQuestionInput(pq, topic.id));
            const found = existing.get(d.stem);
            if (found) {
              ids.push(found);
              r.skippedQuestions++;
              continue;
            }
            const { options, answerSpec } = toRecord(d);
            const id = randomUUID();
            rows.push({
              id,
              type: d.type,
              stem: d.stem,
              explanation: d.explanation,
              difficulty: d.difficulty,
              marks: d.marks,
              topicId: topic.id,
              gradeId: grade.id,
              medium: course.medium,
              answerSpec,
              status: "PUBLISHED",
              createdById: viewer!.id,
            });
            options.forEach((o, i) => optionRows.push({ questionId: id, content: o.content, isCorrect: o.isCorrect, sortOrder: i }));
            ids.push(id);
            r.questions++;
          }
          // One insert per table keeps a whole grade fast on a remote database.
          if (rows.length) {
            await tx.question.createMany({ data: rows });
            await tx.questionOption.createMany({ data: optionRows });
          }
          const qt = quizTitle(ch);
          if (await tx.assessment.findFirst({ where: { courseId, title: qt }, select: { id: true } })) {
            r.skippedQuizzes++;
            return;
          }
          await tx.assessment.create({
            data: {
              type: "QUIZ",
              title: qt,
              instructions: "Practice questions for this chapter. Answers and worked solutions are shown when you submit.",
              courseId,
              topicId: topic.id,
              status: "DRAFT",
              maxAttempts: 3,
              passPercent: 50,
              answerRelease: "AFTER_SUBMIT",
              shuffleQuestions: true,
              shuffleOptions: true,
              createdById: viewer!.id,
              questions: { create: ids.map((questionId, i) => ({ questionId, sortOrder: i })) },
            },
          });
          r.quizzes++;
        },
        { timeout: 60_000, maxWait: 10_000 },
      );
    }
  }

  await db.auditLog.create({
    data: { actorId: viewer!.id, action: "textbook.import", entityType: "course", entityId: courseId, after: { packId, ...r } },
  });
  return r;
}
