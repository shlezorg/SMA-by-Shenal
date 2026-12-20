import { describe, expect, it } from "vitest";
import { mark } from "@/modules/assessments/marking";
import { equivalent, MathInputError, numericValue, parseAnswer, previewTex } from "@/modules/assessments/math";
import { parseColomboLocal, toColomboLocal } from "@/modules/assessments/time";

describe("maths answers", () => {
  it.each([
    ["2(x+1)", "2x+2"],
    ["x^2-4", "(x-2)(x+2)"],
    ["(x+1)^2", "x²+2x+1"],
    ["2xy", "2*y*x"],
    ["x/2", "0.5x"],
    ["2πr", "2*pi*r"],
    ["sqrt(x)+1", "√x+1"],
    ["a−b", "-(b-a)"],
    ["3÷4", "0.75"],
    ["sqrt(y-3)", "(y-3)^0.5"],
    ["a(x+y)", "ax+ay"],
    ["3m(2m-3)", "6m^2-9m"],
    ["2ab(a+2b-3)", "2a^2*b+4a*b^2-6ab"],
  ])("%s is the same as %s", (a, b) => expect(equivalent(a, b)).toBe(true));

  it.each([
    ["2x+3", "2x+4"],
    ["x^2", "2x"],
    ["(x+1)^2", "x^2+1"],
    ["1/3", "0.33"],
    ["x", "y"],
  ])("%s differs from %s", (a, b) => expect(equivalent(a, b)).toBe(false));

  it("reads numbers, fractions and negatives", () => {
    expect(numericValue("3/4")).toBe(0.75);
    expect(numericValue("−2.5")).toBe(-2.5);
    expect(() => numericValue("2x")).toThrow(MathInputError);
  });

  it.each(["import(1)", "x=2", "[1,2]", "max(1,2)", '"a"', "x.y", "f(x)=2"])("refuses %s", (bad) => {
    expect(() => parseAnswer(bad)).toThrow(MathInputError);
  });

  it("previews LaTeX for valid input only", () => {
    expect(previewTex("x^2+1/2")).toContain("\\frac{1}{2}");
    expect(previewTex("(x+")).toBeNull();
  });
});

describe("marking", () => {
  const opts = [
    { id: "00000000-0000-4000-8000-000000000001", isCorrect: true },
    { id: "00000000-0000-4000-8000-000000000002", isCorrect: false },
    { id: "00000000-0000-4000-8000-000000000003", isCorrect: true },
  ];
  it("marks choices", () => {
    expect(mark({ type: "MCQ_SINGLE", answerSpec: null, options: opts.slice(0, 2) }, { optionId: opts[0]!.id }).correct).toBe(true);
    expect(mark({ type: "MCQ_MULTI", answerSpec: null, options: opts }, { optionIds: [opts[0]!.id] }).correct).toBe(false);
    expect(mark({ type: "MCQ_MULTI", answerSpec: null, options: opts }, { optionIds: [opts[2]!.id, opts[0]!.id] }).correct).toBe(true);
  });
  it("marks numbers within tolerance and explains unreadable answers", () => {
    const q = { type: "NUMERIC", answerSpec: { value: 3.14, tolerance: 0.01 }, options: [] };
    expect(mark(q, { text: "3.149" }).correct).toBe(true);
    expect(mark(q, { text: "3.2" }).correct).toBe(false);
    expect(mark(q, { text: "abc(" })).toMatchObject({ correct: false, note: expect.any(String) });
    expect(mark(q, null)).toMatchObject({ correct: false, note: "Not answered." });
  });
});

describe("Sri Lanka time", () => {
  it("reads datetime-local values as UTC+05:30", () => {
    expect(parseColomboLocal("2026-12-20T14:30")?.toISOString()).toBe("2026-12-20T09:00:00.000Z");
    expect(toColomboLocal(new Date("2026-12-20T09:00:00Z"))).toBe("2026-12-20T14:30");
    expect(parseColomboLocal("nonsense")).toBeNull();
  });
});
