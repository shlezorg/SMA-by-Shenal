import { Alert } from "@/components/ui/alert";

const OK: Record<string, string> = {
  "question-added": "Question saved.",
  "question-saved": "Question saved.",
  "question-deleted": "Question deleted.",
  copied: "Copy made. Edit it below; the original stays as it was.",
  created: "Quiz created. Now choose its questions, then publish it.",
  "questions-saved": "Questions saved.",
  "quiz-published": "Published. Students in this course can now take it.",
  "quiz-draft": "Moved back to draft. Students can no longer start it.",
  "quiz-archived": "Archived. Students can no longer start it; results are kept.",
  "quiz-deleted": "Quiz deleted.",
};

/** The result of the last form on the page (?ok= or ?error=). */
export function AssessmentFlash({ ok, error }: { ok?: string | string[]; error?: string | string[] }) {
  if (typeof error === "string" && error) return <Alert tone="danger" title={error.slice(0, 200)} />;
  if (typeof ok === "string" && OK[ok]) return <Alert tone="success" title={OK[ok]} />;
  return null;
}
