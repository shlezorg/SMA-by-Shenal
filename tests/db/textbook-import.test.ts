import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { ForbiddenError } from "@/lib/auth/permissions";
import { setAssessmentStatus } from "@/modules/assessments/assessments";
import { getAttemptToTake, startAttempt } from "@/modules/assessments/attempts";
import { importTextbookPack, quizTitle } from "@/modules/assessments/textbook-import";
import { loadPack } from "@/modules/assessments/textbook-packs";
import { makeUser, resetDb, testDb } from "./helpers";

const db = testDb();
beforeEach(() => resetDb(db));
afterAll(() => db.$disconnect());

describe("textbook import", () => {
  it("creates a draft course with chapters, questions and draft quizzes, and is safe to run twice", async () => {
    const pack = await loadPack("grade-06-en");
    const chapters = pack.parts.flatMap((p) => p.chapters);
    const total = chapters.reduce((n, c) => n + c.questions.length, 0);
    await db.grade.create({ data: { level: 6, name: "Grade 6" } });
    const admin = await makeUser(db, ["ACADEMY_ADMIN"]);
    const teacher = await makeUser(db, ["TEACHER"]);
    await expect(importTextbookPack(db, teacher, "grade-06-en", { newCourse: true })).rejects.toBeInstanceOf(ForbiddenError);

    const r = await importTextbookPack(db, admin, "grade-06-en", { newCourse: true });
    expect(r).toMatchObject({ createdCourse: true, subjects: pack.parts.length, topics: chapters.length, questions: total, quizzes: chapters.length });
    const course = await db.course.findUniqueOrThrow({ where: { id: r.courseId } });
    expect(course).toMatchObject({ status: "DRAFT", medium: "ENGLISH" });
    expect(await db.question.count({ where: { status: "PUBLISHED", topic: { subject: { courseId: r.courseId } } } })).toBe(total);
    expect(await db.assessment.count({ where: { courseId: r.courseId, status: "DRAFT" } })).toBe(chapters.length);

    const again = await importTextbookPack(db, admin, "grade-06-en", { courseId: r.courseId });
    expect(again).toMatchObject({ createdCourse: false, subjects: 0, topics: 0, questions: 0, quizzes: 0, skippedQuestions: total, skippedQuizzes: chapters.length });

    // A published chapter quiz can be taken by an enrolled student, and no answer key is sent.
    const first = chapters[0];
    const quiz = await db.assessment.findFirstOrThrow({ where: { courseId: r.courseId, title: quizTitle(first) } });
    await setAssessmentStatus(db, admin, quiz.id, "PUBLISHED");
    await db.course.update({ where: { id: r.courseId }, data: { status: "PUBLISHED" } });
    const student = await makeUser(db, ["STUDENT"]);
    await db.enrolment.create({ data: { studentId: student.id, courseId: r.courseId, status: "ACTIVE", source: "MANUAL" } });
    const attempt = await startAttempt(db, student, quiz.id);
    const take = await getAttemptToTake(db, student, attempt.id);
    expect(take?.questions).toHaveLength(first.questions.length);
    expect(JSON.stringify(take)).not.toMatch(/isCorrect|answerSpec/);
  });

  it("refuses a course of another grade and a missing grade", async () => {
    const admin = await makeUser(db, ["ACADEMY_ADMIN"]);
    await expect(importTextbookPack(db, admin, "grade-06-en", { newCourse: true })).rejects.toThrow(/Add Grade 6/);
    const g7 = await db.grade.create({ data: { level: 7, name: "Grade 7" } });
    await db.grade.create({ data: { level: 6, name: "Grade 6" } });
    const c = await db.course.create({ data: { slug: "g7", title: "Grade 7", gradeId: g7.id, medium: "ENGLISH" } });
    await expect(importTextbookPack(db, admin, "grade-06-en", { courseId: c.id })).rejects.toThrow(/Grade 6 course/);
  });
});
