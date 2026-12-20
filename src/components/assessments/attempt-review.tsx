import { CheckCircle2, CircleSlash, XCircle } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { RichText } from "@/components/ui/rich-text";
import { cn } from "@/lib/cn";
import type { getAttemptResult } from "@/modules/assessments/attempts";
import { marksLabel } from "@/modules/assessments/labels";

type Result = Extract<NonNullable<Awaited<ReturnType<typeof getAttemptResult>>>, { inProgress: false }>;

const dateFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Colombo" });
const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** A marked attempt: score, then each question with the student's answer and, when released, the correct one. */
export function AttemptReview({ r, showStudent = false }: { r: Result; showStudent?: boolean }) {
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <p className="text-sm text-ink-600">
          {r.assessment.course.title}
          {showStudent && ` · ${r.student.name}`} · attempt {r.attemptNumber}
          {r.submittedAt && ` · ${dateFmt.format(r.submittedAt)}`}
        </p>
        <h2 className="text-2xl">{r.assessment.title}</h2>
      </header>
      <section aria-label="Score" className="flex flex-wrap items-center gap-6 rounded-[var(--radius-card)] border border-ink-200 bg-white p-5">
        <p className="text-4xl font-bold text-ink-900">{Math.round(r.percent)}%</p>
        <p className="text-ink-700">
          {fmt(r.score)} of {fmt(r.maxScore)} marks
          <br />
          {r.questions.filter((q) => q.correct).length} of {r.questions.length} questions correct
        </p>
        {r.passed !== null && <Badge tone={r.passed ? "success" : "warning"}>{r.passed ? "Passed" : `Pass mark ${r.assessment.passPercent}%`}</Badge>}
        {r.status === "AUTO_SUBMITTED" && <Badge tone="neutral">Submitted when time ran out</Badge>}
      </section>
      {!r.reveal && (
        <Alert tone="info" title="Correct answers aren’t shown yet">
          {r.assessment.answerRelease === "AFTER_CLOSE" && r.assessment.closesAt
            ? `They appear after the quiz closes on ${dateFmt.format(r.assessment.closesAt)}.`
            : "Your teacher has chosen to show scores only for this quiz."}
        </Alert>
      )}
      <ol className="flex flex-col gap-4">
        {r.questions.map((q) => {
          const Icon = !q.answered ? CircleSlash : q.correct ? CheckCircle2 : XCircle;
          return (
            <li key={q.position} className={cn("flex flex-col gap-3 rounded-[var(--radius-card)] border bg-white p-5", q.correct ? "border-success-700/30" : "border-ink-200")}>
              <div className="flex items-start gap-3">
                <Icon className={cn("mt-0.5 size-5 shrink-0", q.correct ? "text-success-700" : q.answered ? "text-danger-700" : "text-ink-400")} aria-hidden="true" />
                <div className="flex flex-1 flex-col gap-1">
                  <p className="text-sm font-semibold text-ink-600">
                    Question {q.position} · {fmt(q.awarded)} / {marksLabel(q.marks)} ·{" "}
                    <span className={q.correct ? "text-success-700" : "text-danger-700"}>{!q.answered ? "Not answered" : q.correct ? "Correct" : "Incorrect"}</span>
                  </p>
                  <RichText source={q.stem} />
                </div>
              </div>
              <dl className="grid gap-2 pl-8 text-sm sm:grid-cols-[10rem_1fr]">
                <dt className="text-ink-600">{showStudent ? "Answer given" : "Your answer"}</dt>
                <dd className="font-medium text-ink-900">{q.given ? <RichText source={q.given} /> : "—"}</dd>
                {q.note && q.answered && !q.correct && (
                  <>
                    <dt className="text-ink-600">Note</dt>
                    <dd className="text-ink-700">{q.note}</dd>
                  </>
                )}
                {q.answer !== null && (
                  <>
                    <dt className="text-ink-600">Correct answer</dt>
                    <dd className="font-medium text-success-700">{q.type === "EXPRESSION" || q.type === "NUMERIC" ? <code className="font-mono">{q.answer}</code> : <RichText source={q.answer} />}</dd>
                  </>
                )}
              </dl>
              {q.explanation && (
                <div className="ml-8 rounded-lg bg-ink-50 p-4">
                  <p className="mb-1 text-sm font-semibold text-ink-800">Explanation</p>
                  <RichText source={q.explanation} />
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
