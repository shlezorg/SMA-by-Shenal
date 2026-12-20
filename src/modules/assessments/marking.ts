import { z } from "zod";
import { equivalent, MathInputError, numericValue } from "./math";

/**
 * Automatic marking. Pure functions: given a question's answer key and a
 * student's response, decide whether it is correct. Runs only on the server,
 * against the answer key stored in the database, never against anything the
 * browser sends about correctness.
 */

export const AUTO_MARKED = ["MCQ_SINGLE", "MCQ_MULTI", "TRUE_FALSE", "NUMERIC", "EXPRESSION"] as const;
export type AutoMarkedType = (typeof AUTO_MARKED)[number];

export const numericSpec = z.object({ value: z.number().finite(), tolerance: z.number().min(0).default(0) });
export const expressionSpec = z.object({ expression: z.string().min(1) });

export const responseSchema = z.union([
  z.object({ optionId: z.string().uuid() }),
  z.object({ optionIds: z.array(z.string().uuid()).max(20) }),
  z.object({ text: z.string().max(200) }),
]);
export type AnswerResponse = z.infer<typeof responseSchema>;

export interface MarkableQuestion {
  type: string;
  answerSpec: unknown;
  options: { id: string; isCorrect: boolean }[];
}

export interface MarkResult {
  correct: boolean;
  /** Shown to the student when their typed answer couldn't be read. */
  note?: string;
}

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

export function mark(q: MarkableQuestion, response: AnswerResponse | null): MarkResult {
  if (!response) return { correct: false, note: "Not answered." };
  switch (q.type) {
    case "MCQ_SINGLE":
    case "TRUE_FALSE": {
      if (!("optionId" in response)) return { correct: false };
      return { correct: q.options.some((o) => o.id === response.optionId && o.isCorrect) };
    }
    case "MCQ_MULTI": {
      if (!("optionIds" in response)) return { correct: false };
      const right = q.options.filter((o) => o.isCorrect).map((o) => o.id);
      return { correct: sameSet([...new Set(response.optionIds)], right) };
    }
    case "NUMERIC": {
      if (!("text" in response) || !response.text.trim()) return { correct: false, note: "Not answered." };
      const spec = numericSpec.parse(q.answerSpec);
      try {
        const v = numericValue(response.text);
        return { correct: Math.abs(v - spec.value) <= Math.max(spec.tolerance, 1e-9 * Math.max(1, Math.abs(spec.value))) };
      } catch (err) {
        return { correct: false, note: err instanceof MathInputError ? err.message : "We couldn't read that answer." };
      }
    }
    case "EXPRESSION": {
      if (!("text" in response) || !response.text.trim()) return { correct: false, note: "Not answered." };
      const spec = expressionSpec.parse(q.answerSpec);
      try {
        return { correct: equivalent(spec.expression, response.text) };
      } catch (err) {
        return { correct: false, note: err instanceof MathInputError ? err.message : "We couldn't read that answer." };
      }
    }
    default:
      throw new Error(`Question type ${q.type} is not marked automatically.`);
  }
}
