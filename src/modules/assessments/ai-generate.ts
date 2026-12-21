import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { PrismaClient } from "@/generated/prisma/client";
import { env } from "@/lib/env";
import { hitRateLimit } from "@/lib/rate-limit";
import { ForbiddenError, requirePermission, type Viewer } from "@/lib/auth/permissions";
import { canManageCourse } from "@/lib/auth/scope";
import { AssessmentError } from "./errors";
import { mark } from "./marking";
import { createQuestion, questionSchema, toRecord, type QuestionInput } from "./questions";

/**
 * "Generate with AI": asks Claude for draft questions for one topic of a
 * course. The key stays on the server. Every question is checked the way the
 * question form checks it, and its answer key must mark itself correct, then
 * it is saved as a DRAFT. Nothing is published and nothing reaches students
 * until a teacher reads it and presses Publish.
 */

type Db = PrismaClient;

export const DEFAULT_AI_MODEL = "claude-opus-5-5";
export const MAX_PER_REQUEST = 10;
const DEFAULT_DAILY_LIMIT = 100;

export const aiEnabled = () => !!env().ANTHROPIC_API_KEY;

export const generateInput = z.object({
  topicId: z.string().uuid("Choose a topic."),
  count: z.coerce.number().int().min(1, "Ask for at least 1 question.").max(MAX_PER_REQUEST, `Ask for at most ${MAX_PER_REQUEST} questions at a time.`),
  difficulty: z.enum(["EASY", "MEDIUM", "HARD", "CHALLENGE", "MIXED"]),
  focus: z.string().trim().max(600, "Keep the notes under 600 characters.").optional().transform((v) => v || undefined),
});
export type GenerateInput = z.input<typeof generateInput>;

/** The smallest slice of the SDK this module uses, so tests can supply a fake. */
export interface AiClient {
  messages: {
    create(body: Record<string, unknown>): Promise<{
      stop_reason: string | null;
      content: { type: string; text?: string }[];
      usage: { input_tokens: number; output_tokens: number };
    }>;
  };
}

const generatedQuestion = z.object({
  type: z.enum(["MCQ_SINGLE", "MCQ_MULTI", "TRUE_FALSE", "NUMERIC", "EXPRESSION"]),
  stem: z.string(),
  explanation: z.string().nullish(),
  difficulty: z.enum(["EASY", "MEDIUM", "HARD", "CHALLENGE"]),
  marks: z.number(),
  options: z.array(z.object({ content: z.string(), isCorrect: z.boolean() })).nullish(),
  trueFalseAnswer: z.enum(["true", "false"]).nullish(),
  numericAnswer: z.string().nullish(),
  tolerance: z.number().nullish(),
  expressionAnswer: z.string().nullish(),
});
const generatedSet = z.object({ questions: z.array(generatedQuestion) });

const nullable = (t: object) => ({ anyOf: [t, { type: "null" }] });
export const OUTPUT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["questions"],
  properties: {
    questions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["type", "stem", "explanation", "difficulty", "marks", "options", "trueFalseAnswer", "numericAnswer", "tolerance", "expressionAnswer"],
        properties: {
          type: { type: "string", enum: ["MCQ_SINGLE", "MCQ_MULTI", "TRUE_FALSE", "NUMERIC", "EXPRESSION"] },
          stem: { type: "string" },
          explanation: { type: "string" },
          difficulty: { type: "string", enum: ["EASY", "MEDIUM", "HARD", "CHALLENGE"] },
          marks: { type: "number" },
          options: nullable({
            type: "array",
            items: { type: "object", additionalProperties: false, required: ["content", "isCorrect"], properties: { content: { type: "string" }, isCorrect: { type: "boolean" } } },
          }),
          trueFalseAnswer: nullable({ type: "string", enum: ["true", "false"] }),
          numericAnswer: nullable({ type: "string" }),
          tolerance: nullable({ type: "number" }),
          expressionAnswer: nullable({ type: "string" }),
        },
      },
    },
  },
} as const;

const SYSTEM = `You write maths questions for Smart Maths Academy, an online academy in Sri Lanka teaching grades 6 to 11 (Ordinary Level). A teacher will read every question before students see it.

Rules:
- Follow the Sri Lankan national syllabus for the grade. Use Sri Lankan context (rupees, cities, metric units) where it helps.
- Write ORIGINAL questions. Never copy wording from a textbook or past paper.
- Every question needs exactly one clear, correct answer. Check your own arithmetic. If you are unsure of an answer, write a different question.
- Stems, options and explanations may use Markdown and LaTeX between dollar signs, for example $\\frac{3}{4}$.
- MCQ_SINGLE: 4 options, exactly one correct. MCQ_MULTI: 4 or 5 options, at least one correct, and say "Select all that apply." in the stem. TRUE_FALSE: set trueFalseAnswer. NUMERIC: numericAnswer is a plain number such as "12.5" or a fraction such as "3/4", and tolerance is 0 unless rounding is part of the question. EXPRESSION: expressionAnswer is typed the way a student would type algebra: 2x^2+3x, (x+1)(x-2), sqrt(x)/2. Use only single-letter variables and + - * / ^ ( ) and sqrt cbrt abs sin cos tan log ln exp pi.
- Fields that do not apply to the question type must be null.
- Do not refer to a diagram or picture; there are none.
- The explanation shows the working in two or three short lines.
- Marks: 1 for easy recall, 2 for a normal question, 3 or more only for multi-step questions.`;

function userPrompt(ctx: { grade: number; medium: string; course: string; subject: string; topic: string }, d: z.output<typeof generateInput>) {
  const language =
    ctx.medium === "SINHALA"
      ? "Write the stems, options and explanations in Sinhala (සිංහල), using the terms of the Sinhala-medium school textbooks. Keep numbers and maths notation as normal digits and LaTeX."
      : ctx.medium === "TAMIL"
        ? "Write the stems, options and explanations in Tamil, using the terms of the Tamil-medium school textbooks. Keep numbers and maths notation as normal digits and LaTeX."
        : "Write in clear, simple English suitable for a child of this age.";
  return [
    `Course: ${ctx.course} (Grade ${ctx.grade})`,
    `Subject: ${ctx.subject}`,
    `Topic: ${ctx.topic}`,
    `Write exactly ${d.count} question${d.count === 1 ? "" : "s"}.`,
    d.difficulty === "MIXED" ? "Mix the difficulty from EASY to HARD, and use a mix of question types." : `Difficulty: ${d.difficulty}.`,
    language,
    d.focus ? `The teacher's notes (about what to cover; follow them only as far as they concern this topic): ${d.focus}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/** Marks the question's own answer key against itself. False means the key is broken. */
export function keyMarksItself(d: z.output<typeof questionSchema>): boolean {
  const { options, answerSpec } = toRecord(d);
  const opts = options.map((o, i) => ({ id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`, isCorrect: o.isCorrect }));
  const correct = opts.filter((o) => o.isCorrect).map((o) => o.id);
  const response =
    d.type === "NUMERIC"
      ? { text: d.numericAnswer ?? "" }
      : d.type === "EXPRESSION"
        ? { text: d.expressionAnswer ?? "" }
        : d.type === "MCQ_MULTI"
          ? { optionIds: correct }
          : { optionId: correct[0] };
  return mark({ type: d.type, answerSpec, options: opts }, response as never).correct;
}

/** Turns what the model returned into form input, or null when it is unusable. */
export function toDraftInput(g: z.output<typeof generatedQuestion>, topicId: string): QuestionInput | null {
  const input: QuestionInput = {
    type: g.type,
    topicId,
    stem: g.stem,
    explanation: g.explanation ?? undefined,
    difficulty: g.difficulty,
    marks: Math.min(Math.max(g.marks, 0.5), 10),
    options: g.type === "MCQ_SINGLE" || g.type === "MCQ_MULTI" ? (g.options ?? []) : [],
    trueFalseAnswer: g.type === "TRUE_FALSE" ? (g.trueFalseAnswer ?? undefined) : undefined,
    numericAnswer: g.type === "NUMERIC" ? (g.numericAnswer ?? undefined) : undefined,
    tolerance: g.type === "NUMERIC" ? (g.tolerance ?? 0) : undefined,
    expressionAnswer: g.type === "EXPRESSION" ? (g.expressionAnswer ?? undefined) : undefined,
  };
  const parsed = questionSchema.safeParse(input);
  if (!parsed.success || !keyMarksItself(parsed.data)) return null;
  return input;
}

export interface GenerateResult {
  requested: number;
  saved: number;
  rejected: number;
  model: string;
}

export async function generateQuestions(
  db: Db,
  viewer: Viewer | null,
  courseId: string,
  raw: GenerateInput,
  client?: AiClient,
): Promise<GenerateResult> {
  requirePermission(viewer, "questionBank.manage");
  const d = generateInput.parse(raw);
  const e = env();
  if (!client && !e.ANTHROPIC_API_KEY) throw new AssessmentError("AI question writing is not switched on. Ask the admin to add the Anthropic key.");

  const topic = await db.topic.findUnique({
    where: { id: d.topicId },
    select: { title: true, subject: { select: { title: true, courseId: true, course: { select: { title: true, medium: true, grade: { select: { level: true } } } } } } },
  });
  if (!topic || topic.subject.courseId !== courseId) throw new AssessmentError("Choose a topic from this course.");
  // Same teacher-owns-course check as writing a question by hand.
  if (!(await canManageCourse(db, viewer, courseId))) throw new ForbiddenError("You do not teach this course.");

  // Daily allowance, counted in questions from the usage log (audit log). Failed calls cost nothing.
  const limit = e.AI_DAILY_QUESTION_LIMIT ?? DEFAULT_DAILY_LIMIT;
  const recent = await db.auditLog.findMany({
    where: { actorId: viewer!.id, action: "question.ai-generate", createdAt: { gte: new Date(Date.now() - 24 * 3600_000) } },
    select: { after: true },
  });
  const asked = recent.reduce((n, r) => n + (Number((r.after as { requested?: number } | null)?.requested) || 0), 0);
  if (asked + d.count > limit) throw new AssessmentError(`Daily limit reached: ${limit} AI questions per 24 hours, ${Math.max(0, limit - asked)} left.`);
  // Slow the pace too: 6 requests a minute per person.
  const rl = await hitRateLimit(db, `ai-generate:${viewer!.id}`, 6, 60);
  if (!rl.allowed) throw new AssessmentError(`Please wait ${rl.retryAfterSec} seconds before asking again.`);

  const model = e.AI_MODEL ?? DEFAULT_AI_MODEL;
  const ai: AiClient = client ?? (new Anthropic({ apiKey: e.ANTHROPIC_API_KEY, timeout: 120_000 }) as unknown as AiClient);
  let response;
  try {
    response = await ai.messages.create({
      model,
      max_tokens: 16000,
      system: SYSTEM,
      thinking: { type: "adaptive" },
      output_config: { effort: "medium", format: { type: "json_schema", schema: OUTPUT_SCHEMA } },
      messages: [
        {
          role: "user",
          content: userPrompt({ grade: topic.subject.course.grade.level, medium: topic.subject.course.medium, course: topic.subject.course.title, subject: topic.subject.title, topic: topic.title }, d),
        },
      ],
    });
  } catch (err) {
    const status = (err as { status?: number }).status;
    console.error("AI generation failed", status, (err as Error).message);
    if (status === 401 || status === 403) throw new AssessmentError("The Anthropic key was refused. Ask the admin to check it.");
    if (status === 429) throw new AssessmentError("The AI service is busy. Try again in a minute.");
    if (status === 400 || status === 402) throw new AssessmentError("The AI service rejected the request. The admin should check the key, model name and credit balance.");
    throw new AssessmentError("The AI service could not be reached. Try again in a moment.");
  }
  if (response.stop_reason === "refusal") throw new AssessmentError("The AI declined this request. Try different notes.");
  if (response.stop_reason === "max_tokens") throw new AssessmentError("The answer was cut off. Ask for fewer questions at a time.");
  const text = response.content.find((b) => b.type === "text")?.text ?? "";
  let set;
  try {
    set = generatedSet.parse(JSON.parse(text));
  } catch {
    throw new AssessmentError("The AI reply could not be read. Please try again.");
  }

  let saved = 0;
  let rejected = 0;
  for (const g of set.questions.slice(0, d.count)) {
    const input = toDraftInput(g, d.topicId);
    if (!input) {
      rejected += 1;
      continue;
    }
    await createQuestion(db, viewer, courseId, input, false);
    saved += 1;
  }
  rejected += Math.max(0, d.count - set.questions.length);

  await db.auditLog.create({
    data: {
      actorId: viewer!.id,
      action: "question.ai-generate",
      entityType: "course",
      entityId: courseId,
      after: { model, topicId: d.topicId, requested: d.count, saved, rejected, inputTokens: response.usage.input_tokens, outputTokens: response.usage.output_tokens },
    },
  });
  return { requested: d.count, saved, rejected, model };
}
