/** Display labels; safe in the browser. */
export const QUESTION_TYPE_SHORT: Record<string, string> = {
  MCQ_SINGLE: "Multiple choice",
  MCQ_MULTI: "Multiple answers",
  TRUE_FALSE: "True / false",
  NUMERIC: "Number",
  EXPRESSION: "Expression",
};
export const DIFFICULTY_LABEL: Record<string, string> = { EASY: "Easy", MEDIUM: "Medium", HARD: "Hard", CHALLENGE: "Challenge" };
export const STATUS_BADGE = {
  PUBLISHED: { tone: "success", label: "Published" },
  DRAFT: { tone: "neutral", label: "Draft" },
  ARCHIVED: { tone: "warning", label: "Archived" },
} as const;
export const KIND_LABEL: Record<string, string> = { QUIZ: "Quiz", EXAM: "Exam", MOCK_EXAM: "Mock exam" };

/** "2 marks", "0.5 marks", "1 mark"; pass a translate function for another language. */
export const marksLabel = (n: number, t?: (text: string, vars?: Record<string, string | number>) => string) => {
  const shown = Number.isInteger(n) ? n : n.toFixed(1);
  if (!t) return `${shown} mark${n === 1 ? "" : "s"}`;
  return n === 1 ? t("{n} mark", { n: shown }) : t("{n} marks", { n: shown });
};

/** Plain-text start of a Markdown question, for lists. */
export function snippet(stem: string, max = 140) {
  const plain = stem.replace(/\$\$?([^$]+)\$\$?/g, "$1").replace(/[*_`#>]/g, "").replace(/\s+/g, " ").trim();
  return plain.length > max ? `${plain.slice(0, max - 1)}…` : plain;
}
