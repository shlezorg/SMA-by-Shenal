import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { ForbiddenError } from "@/lib/auth/permissions";
import { createAssessment, setAssessmentQuestions, setAssessmentStatus, assessmentResults, updateAssessment } from "@/modules/assessments/assessments";
import {
  getAttemptResult,
  getAttemptToTake,
  listCourseAssessmentsForStudent,
  listResultsForStudent,
  saveAnswer,
  startAttempt,
  submitAttempt,
} from "@/modules/assessments/attempts";
import { AssessmentError } from "@/modules/assessments/errors";
import { createQuestion, deleteQuestion, setQuestionStatus, updateQuestion, type QuestionInput } from "@/modules/assessments/questions";
import { makeCourseWithLesson, makeUser, resetDb, testDb } from "./helpers";

const db = testDb();
beforeEach(() => resetDb(db));
afterAll(() => db.$disconnect());

async function setup() {
  const c = await makeCourseWithLesson(db);
  const teacher = await makeUser(db, ["TEACHER"]);
  await db.courseTeacher.create({ data: { courseId: c.course.id, teacherId: teacher.id } });
  const student = await makeUser(db, ["STUDENT"]);
  await db.enrolment.create({ data: { studentId: student.id, courseId: c.course.id, status: "ACTIVE", source: "MANUAL" } });
  const base = { topicId: c.topic.id, difficulty: "MEDIUM" as const, marks: 2 };
  const qs: Record<string, QuestionInput> = {
    mcq: { ...base, type: "MCQ_SINGLE", stem: "What is $2+2$?", options: [{ content: "3", isCorrect: false }, { content: "4", isCorrect: true }, { content: "5", isCorrect: false }] },
    multi: { ...base, type: "MCQ_MULTI", stem: "Which are prime?", options: [{ content: "2", isCorrect: true }, { content: "4", isCorrect: false }, { content: "7", isCorrect: true }] },
    tf: { ...base, type: "TRUE_FALSE", stem: "$0$ is even.", trueFalseAnswer: "true" },
    num: { ...base, type: "NUMERIC", stem: "Write $\\frac{3}{4}$ as a decimal.", numericAnswer: "0.75" },
    expr: { ...base, type: "EXPRESSION", stem: "Expand $2(x+3)$.", expressionAnswer: "2x+6", explanation: "Multiply each term by 2." },
  };
  const ids: Record<string, string> = {};
  for (const [k, input] of Object.entries(qs)) ids[k] = (await createQuestion(db, teacher, c.course.id, input, true)).id;
  return { c, teacher, student, ids };
}

async function quiz(s: Awaited<ReturnType<typeof setup>>, extra: object = {}) {
  const a = await createAssessment(db, s.teacher, s.c.course.id, {
    title: "Week 1 quiz",
    type: "QUIZ",
    maxAttempts: 2,
    answerRelease: "AFTER_SUBMIT",
    shuffleQuestions: true,
    shuffleOptions: true,
    ...extra,
  });
  await setAssessmentQuestions(db, s.teacher, a.id, Object.values(s.ids));
  await setAssessmentStatus(db, s.teacher, a.id, "PUBLISHED");
  return a.id;
}

describe("question bank", () => {
  it("validates answer keys and keeps other teachers out", async () => {
    const s = await setup();
    const other = await makeUser(db, ["TEACHER"]);
    const input: QuestionInput = { topicId: s.c.topic.id, difficulty: "EASY", marks: 1, type: "MCQ_SINGLE", stem: "Pick one", options: [{ content: "a", isCorrect: true }, { content: "b", isCorrect: true }] };
    await expect(createQuestion(db, s.teacher, s.c.course.id, input)).rejects.toThrow(/exactly one/);
    await expect(createQuestion(db, s.teacher, s.c.course.id, { ...input, type: "EXPRESSION", expressionAnswer: "2x+" })).rejects.toThrow(/Answer:/);
    await expect(createQuestion(db, other, s.c.course.id, { ...input, options: [{ content: "a", isCorrect: true }, { content: "b", isCorrect: false }] })).rejects.toBeInstanceOf(ForbiddenError);
    expect(await db.question.count()).toBe(5);
  });

  it("only published questions go into a quiz, and a quiz needs questions to publish", async () => {
    const s = await setup();
    const draft = await createQuestion(db, s.teacher, s.c.course.id, { topicId: s.c.topic.id, difficulty: "EASY", marks: 1, type: "TRUE_FALSE", stem: "Draft one", trueFalseAnswer: "false" });
    const a = await createAssessment(db, s.teacher, s.c.course.id, { title: "Quick check", type: "QUIZ", maxAttempts: 1, answerRelease: "AFTER_SUBMIT", shuffleQuestions: false, shuffleOptions: false });
    await expect(setAssessmentStatus(db, s.teacher, a.id, "PUBLISHED")).rejects.toThrow(/at least one question/);
    await expect(setAssessmentQuestions(db, s.teacher, a.id, [draft.id])).rejects.toThrow(/published questions/);
  });
});

describe("taking a quiz", () => {
  it("serves questions without answers, marks every type on the server, and locks used questions", async () => {
    const s = await setup();
    const id = await quiz(s);
    const outsider = await makeUser(db, ["STUDENT"]);
    await expect(startAttempt(db, outsider, id)).rejects.toThrow(/not found/);

    const { id: attemptId } = await startAttempt(db, s.student, id);
    expect((await startAttempt(db, s.student, id)).id).toBe(attemptId); // resumes
    const take = await getAttemptToTake(db, s.student, attemptId);
    if (take.finished) throw new Error("should be open");
    expect(take.questions).toHaveLength(5);
    expect(JSON.stringify(take)).not.toMatch(/isCorrect|answerSpec|explanation/);

    const q = (k: string) => take.questions.find((x) => x.id === s.ids[k])!;
    const opt = (k: string, content: string) => q(k).options.find((o) => o.content === content)!.id;
    await saveAnswer(db, s.student, attemptId, s.ids.mcq!, { optionId: opt("mcq", "4") });
    await saveAnswer(db, s.student, attemptId, s.ids.multi!, { optionIds: [opt("multi", "2")] }); // incomplete → wrong
    await saveAnswer(db, s.student, attemptId, s.ids.tf!, { optionId: opt("tf", "True") });
    await saveAnswer(db, s.student, attemptId, s.ids.num!, { text: "3/4" });
    await saveAnswer(db, s.student, attemptId, s.ids.expr!, { text: "2(3+x)" });
    await expect(saveAnswer(db, s.student, attemptId, s.ids.num!, { optionId: opt("mcq", "4") })).rejects.toBeInstanceOf(AssessmentError);
    await expect(saveAnswer(db, outsider, attemptId, s.ids.num!, { text: "1" })).rejects.toThrow(/not found/);

    await submitAttempt(db, s.student, attemptId);
    const r = await getAttemptResult(db, s.student, attemptId);
    if (!r || r.inProgress) throw new Error("expected a result");
    expect(r).toMatchObject({ score: 8, maxScore: 10, percent: 80, reveal: true });
    expect(r.questions.find((x) => x.stem.startsWith("Expand"))).toMatchObject({ correct: true, answer: "2x+6", explanation: "Multiply each term by 2." });
    expect(r.questions.find((x) => x.stem.startsWith("Which"))).toMatchObject({ correct: false, given: "2", answer: expect.stringMatching(/^(2; 7|7; 2)$/) });
    await expect(saveAnswer(db, s.student, attemptId, s.ids.num!, { text: "1" })).rejects.toThrow(/already been submitted/);

    await expect(updateQuestion(db, s.teacher, s.ids.num!, { topicId: s.c.topic.id, difficulty: "EASY", marks: 1, type: "NUMERIC", stem: "Changed", numericAnswer: "1" })).rejects.toThrow(/Make a copy/);
    await expect(deleteQuestion(db, s.teacher, s.ids.num!)).rejects.toThrow(/Archive/);
    await expect(setQuestionStatus(db, s.teacher, s.ids.num!, "ARCHIVED")).rejects.toThrow(/published quiz/);

    const results = await assessmentResults(db, s.teacher, id);
    expect(results).toHaveLength(1);
    expect(results[0]!.best).toBe(80);
  });

  it("limits attempts and respects the opening window", async () => {
    const s = await setup();
    const id = await quiz(s, { maxAttempts: 1 });
    const { id: a1 } = await startAttempt(db, s.student, id);
    await submitAttempt(db, s.student, a1);
    await expect(startAttempt(db, s.student, id)).rejects.toThrow(/all your attempts/);
    const list = await listCourseAssessmentsForStudent(db, s.student, s.c.course.id);
    expect(list[0]).toMatchObject({ attemptsUsed: 1, canStart: false, best: 0 });

    const later = await quiz(s, { opensAt: "2099-01-01T09:00" });
    await expect(startAttempt(db, s.student, later)).rejects.toThrow(/hasn't opened/);
  });

  it("submits automatically when time runs out, counting only what was saved in time", async () => {
    const s = await setup();
    const id = await quiz(s, { timeLimitMin: "10", shuffleQuestions: false });
    const start = new Date(Math.ceil(Date.now() / 60_000) * 60_000 + 60_000);
    const at = (min: number) => new Date(start.getTime() + min * 60_000);
    const { id: attemptId } = await startAttempt(db, s.student, id, start);
    const take = await getAttemptToTake(db, s.student, attemptId, start);
    if (take.finished) throw new Error("open");
    expect(take.deadlineAt?.toISOString()).toBe(at(10).toISOString());
    const four = take.questions.find((x) => x.id === s.ids.mcq)!.options.find((o) => o.content === "4")!.id;
    await saveAnswer(db, s.student, attemptId, s.ids.mcq!, { optionId: four }, at(9));
    const late = at(12);
    await expect(saveAnswer(db, s.student, attemptId, s.ids.num!, { text: "0.75" }, late)).rejects.toThrow(/Time is up/);
    const r = await getAttemptResult(db, s.student, attemptId, late);
    if (!r || r.inProgress) throw new Error("expected a result");
    expect(r).toMatchObject({ status: "AUTO_SUBMITTED", score: 2, maxScore: 10 });
  });

  it("holds back answers until the quiz closes when told to; parents see results, other students don't", async () => {
    const s = await setup();
    const id = await quiz(s, { answerRelease: "AFTER_CLOSE", closesAt: "2099-01-01T09:00" });
    const { id: attemptId } = await startAttempt(db, s.student, id);
    await submitAttempt(db, s.student, attemptId);
    const r = await getAttemptResult(db, s.student, attemptId);
    if (!r || r.inProgress) throw new Error("expected a result");
    expect(r.reveal).toBe(false);
    expect(r.questions.every((q) => q.answer === null && q.explanation === null)).toBe(true);

    const teacherView = await getAttemptResult(db, s.teacher, attemptId);
    expect(teacherView && !teacherView.inProgress && teacherView.reveal).toBe(true);

    const parent = await makeUser(db, ["PARENT"]);
    expect(await getAttemptResult(db, parent, attemptId)).toBeNull();
    await db.parentStudentLink.create({ data: { parentId: parent.id, studentId: s.student.id, relationship: "MOTHER", status: "ACTIVE" } });
    expect((await listResultsForStudent(db, parent, s.student.id))?.map((x) => x.id)).toEqual([attemptId]);
    const other = await makeUser(db, ["STUDENT"]);
    expect(await getAttemptResult(db, other, attemptId)).toBeNull();
    expect(await listResultsForStudent(db, other, s.student.id)).toBeNull();
  });

  it("can't change the time limit or questions once students have started", async () => {
    const s = await setup();
    const id = await quiz(s);
    await startAttempt(db, s.student, id);
    await expect(setAssessmentQuestions(db, s.teacher, id, [s.ids.mcq!])).rejects.toThrow(/already started/);
    await expect(
      updateAssessment(db, s.teacher, id, { title: "Renamed", type: "QUIZ", maxAttempts: 2, answerRelease: "AFTER_SUBMIT", shuffleQuestions: true, shuffleOptions: true, timeLimitMin: "5" }),
    ).rejects.toThrow(/time limit/);
    await updateAssessment(db, s.teacher, id, { title: "Renamed", type: "QUIZ", maxAttempts: 3, answerRelease: "AFTER_SUBMIT", shuffleQuestions: true, shuffleOptions: true });
  });
});
