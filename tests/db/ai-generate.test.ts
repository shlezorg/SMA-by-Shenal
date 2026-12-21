import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ForbiddenError } from "@/lib/auth/permissions";
import { generateQuestions, type AiClient } from "@/modules/assessments/ai-generate";
import { makeCourseWithLesson, makeUser, resetDb, testDb } from "./helpers";

const db = testDb();
beforeEach(() => resetDb(db));
afterAll(() => db.$disconnect());

const good = [
  { type: "MCQ_SINGLE", stem: "What is $2+3$?", explanation: "2 + 3 = 5", difficulty: "EASY", marks: 1, options: [{ content: "4", isCorrect: false }, { content: "5", isCorrect: true }, { content: "6", isCorrect: false }], trueFalseAnswer: null, numericAnswer: null, tolerance: null, expressionAnswer: null },
  { type: "NUMERIC", stem: "A pen costs Rs. 15. What do 4 pens cost, in rupees?", explanation: "15 × 4 = 60", difficulty: "MEDIUM", marks: 2, options: null, trueFalseAnswer: null, numericAnswer: "60", tolerance: 0, expressionAnswer: null },
  { type: "EXPRESSION", stem: "Simplify $2(x+3)$.", explanation: "Expand.", difficulty: "MEDIUM", marks: 2, options: null, trueFalseAnswer: null, numericAnswer: null, tolerance: null, expressionAnswer: "2x+6" },
];
const broken = [
  // two options marked correct in a single-answer question
  { type: "MCQ_SINGLE", stem: "Pick the even number", explanation: "", difficulty: "EASY", marks: 1, options: [{ content: "2", isCorrect: true }, { content: "4", isCorrect: true }], trueFalseAnswer: null, numericAnswer: null, tolerance: null, expressionAnswer: null },
  // the answer is not a number
  { type: "NUMERIC", stem: "How many sides has a triangle?", explanation: "", difficulty: "EASY", marks: 1, options: null, trueFalseAnswer: null, numericAnswer: "three", tolerance: 0, expressionAnswer: null },
];

function fake(questions: unknown[], extra: Record<string, unknown> = {}) {
  const create = vi.fn().mockResolvedValue({ stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify({ questions }) }], usage: { input_tokens: 900, output_tokens: 700 }, ...extra });
  return { client: { messages: { create } } as AiClient, create };
}

async function setup() {
  const c = await makeCourseWithLesson(db);
  const teacher = await makeUser(db, ["TEACHER"]);
  await db.courseTeacher.create({ data: { courseId: c.course.id, teacherId: teacher.id } });
  return { c, teacher };
}

describe("AI question generation", () => {
  it("saves valid questions as drafts, throws away broken ones and logs usage", async () => {
    const { c, teacher } = await setup();
    const { client, create } = fake([...good, ...broken]);
    const r = await generateQuestions(db, teacher, c.course.id, { topicId: c.topic.id, count: 5, difficulty: "MIXED", focus: "rupees" }, client);
    expect(r).toMatchObject({ requested: 5, saved: 3, rejected: 2 });

    const rows = await db.question.findMany({ where: { topicId: c.topic.id }, include: { options: true } });
    expect(rows).toHaveLength(3);
    expect(rows.every((q) => q.status === "DRAFT" && q.createdById === teacher.id)).toBe(true);
    expect(rows.find((q) => q.type === "MCQ_SINGLE")!.options.filter((o) => o.isCorrect)).toHaveLength(1);

    const body = create.mock.calls[0]![0];
    expect(body.model).toBe("claude-opus-5-5");
    expect(body.output_config.format.type).toBe("json_schema");
    expect(body.messages[0].content).toContain("Write exactly 5 questions");
    expect(body.messages[0].content).toContain("Sinhala"); // the test course is Sinhala medium
    expect(body.messages[0].content).toContain("rupees");

    const log = await db.auditLog.findFirstOrThrow({ where: { action: "question.ai-generate" } });
    expect(log.after).toMatchObject({ requested: 5, saved: 3, rejected: 2, inputTokens: 900, outputTokens: 700 });
  });

  it("keeps other people out, enforces the daily limit and does not charge failed calls", async () => {
    const { c, teacher } = await setup();
    const input = { topicId: c.topic.id, count: 3, difficulty: "EASY" as const };
    const { client } = fake(good);
    const other = await makeUser(db, ["TEACHER"]);
    await expect(generateQuestions(db, other, c.course.id, input, client)).rejects.toBeInstanceOf(ForbiddenError);
    const student = await makeUser(db, ["STUDENT"]);
    await expect(generateQuestions(db, student, c.course.id, input, client)).rejects.toBeInstanceOf(ForbiddenError);

    const failing = { messages: { create: vi.fn().mockRejectedValue(Object.assign(new Error("boom"), { status: 429 })) } } as AiClient;
    await expect(generateQuestions(db, teacher, c.course.id, input, failing)).rejects.toThrow(/busy/);
    expect(await db.auditLog.count({ where: { action: "question.ai-generate" } })).toBe(0);

    await db.auditLog.create({ data: { actorId: teacher.id, action: "question.ai-generate", entityType: "course", entityId: c.course.id, after: { requested: 99 } } });
    await expect(generateQuestions(db, teacher, c.course.id, { ...input, count: 3 }, client)).rejects.toThrow(/Daily limit/);
  });

  it("rejects bad input and unusable replies", async () => {
    const { c, teacher } = await setup();
    await expect(generateQuestions(db, teacher, c.course.id, { topicId: c.topic.id, count: 99, difficulty: "EASY" }, fake(good).client)).rejects.toThrow();
    const garbage = fake([], { content: [{ type: "text", text: "not json" }] });
    await expect(generateQuestions(db, teacher, c.course.id, { topicId: c.topic.id, count: 2, difficulty: "EASY" }, garbage.client)).rejects.toThrow(/could not be read/);
    const refused = fake([], { stop_reason: "refusal" });
    await expect(generateQuestions(db, teacher, c.course.id, { topicId: c.topic.id, count: 2, difficulty: "EASY" }, refused.client)).rejects.toThrow(/declined/);
    expect(await db.question.count()).toBe(0);
  });
});
