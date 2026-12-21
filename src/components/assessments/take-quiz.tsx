"use client";

import { Check, Clock, Loader2 } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { saveAnswerAction, submitQuizAction } from "@/app/student/quiz-actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import type { AnswerResponse } from "@/modules/assessments/marking";
import { marksLabel } from "@/modules/assessments/labels";
import { MathInput } from "./math-input";
import { useT } from "@/i18n/client";

export interface QuizQuestion {
  id: string;
  position: number;
  type: string;
  marks: number;
  /** Already rendered (Markdown + maths) on the server. */
  stem: React.ReactNode;
  options: { id: string; content: React.ReactNode }[];
  saved: AnswerResponse | null;
}

type SaveState = "idle" | "saving" | "saved" | "error";

function remaining(deadline: number | null, now: number) {
  if (deadline === null) return null;
  return Math.max(0, Math.floor((deadline - now) / 1000));
}
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/**
 * The quiz in progress. Each answer is saved to the server as the student
 * answers. The countdown is only a guide: the server enforces the deadline
 * and submits the saved answers when time runs out.
 */
export function TakeQuiz({ attemptId, deadlineAt, questions }: { attemptId: string; deadlineAt: string | null; questions: QuizQuestion[] }) {
  const t = useT();
  const [answers, setAnswers] = useState<Record<string, AnswerResponse | null>>(() => Object.fromEntries(questions.map((q) => [q.id, q.saved])));
  const [status, setStatus] = useState<Record<string, SaveState>>({});
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [, startTransition] = useTransition();
  const lastSaved = useRef<Record<string, string>>(Object.fromEntries(questions.map((q) => [q.id, JSON.stringify(q.saved)])));
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const [submitting, setSubmitting] = useState(false);
  const deadline = deadlineAt ? new Date(deadlineAt).getTime() : null;
  const left = remaining(deadline, now);
  const answered = questions.filter((q) => {
    const a = answers[q.id];
    return a && ("text" in a ? a.text.trim() : "optionIds" in a ? a.optionIds.length > 0 : true);
  }).length;

  useEffect(() => {
    if (deadline === null) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [deadline]);


  async function persist(questionId: string, response: AnswerResponse) {
    const key = JSON.stringify(response);
    if (lastSaved.current[questionId] === key) return;
    setStatus((s) => ({ ...s, [questionId]: "saving" }));
    const res = await saveAnswerAction(attemptId, questionId, response);
    if (res.ok) lastSaved.current[questionId] = key;
    setStatus((s) => ({ ...s, [questionId]: res.ok ? "saved" : "error" }));
    if (!res.ok) {
      setError(res.error);
      if (res.finished) window.location.reload();
    } else setError(null);
  }

  function save(questionId: string, response: AnswerResponse) {
    clearTimeout(timers.current[questionId]);
    startTransition(() => persist(questionId, response));
  }

  /** Typed answers save a moment after the student stops typing. */
  function saveSoon(questionId: string, response: AnswerResponse) {
    clearTimeout(timers.current[questionId]);
    timers.current[questionId] = setTimeout(() => save(questionId, response), 1200);
  }

  /** Saves anything typed but not yet saved (before submitting). */
  async function flush() {
    for (const t of Object.values(timers.current)) clearTimeout(t);
    await Promise.all(Object.entries(answers).map(([id, a]) => (a ? persist(id, a) : undefined)));
  }

  /** Saves anything outstanding, then submits. The server marks the attempt. */
  async function submit(auto = false) {
    if (submitting) return;
    const missing = questions.length - answered;
    if (!auto && missing > 0 && !window.confirm(missing === 1 ? t("You haven’t answered 1 question. Submit anyway?") : t("You haven’t answered {n} questions. Submit anyway?", { n: missing }))) return;
    setSubmitting(true);
    try {
      await flush();
    } catch {
      // The server still submits whatever was saved.
    }
    const form = new FormData();
    form.set("attemptId", attemptId);
    startTransition(async () => {
      try {
        await submitQuizAction(form);
      } catch (e) {
        // A redirect from the server action is how success arrives; anything else is an error.
        if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw e;
        setError(t("Your quiz couldn’t be submitted. Check your connection and try again."));
        setSubmitting(false);
      }
    });
  }

  // When time runs out, submit what has been saved.
  const autoSubmitted = useRef(false);
  useEffect(() => {
    if (left === 0 && !autoSubmitted.current) {
      autoSubmitted.current = true;
      void submit(true);
    }
    // submit only reads refs and current answers; re-running on its identity is not wanted.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left]);

  function choose(q: QuizQuestion, optionId: string, checked: boolean) {
    let next: AnswerResponse;
    if (q.type === "MCQ_MULTI") {
      const cur = answers[q.id];
      const ids = cur && "optionIds" in cur ? cur.optionIds : [];
      next = { optionIds: checked ? [...new Set([...ids, optionId])] : ids.filter((x) => x !== optionId) };
    } else next = { optionId };
    setAnswers((a) => ({ ...a, [q.id]: next }));
    save(q.id, next);
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="sticky top-0 z-10 -mx-4 flex flex-wrap items-center gap-4 border-b border-ink-200 bg-ink-50/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-[var(--radius-card)] sm:border">
        <span className="text-sm font-semibold text-ink-800">
          {t("{a} of {n} answered", { a: answered, n: questions.length })}
        </span>
        {left !== null && (
          <span className={cn("inline-flex items-center gap-1.5 text-sm font-semibold", left < 60 ? "text-danger-700" : "text-ink-800")} role="timer" aria-live={left < 60 ? "assertive" : "off"}>
            <Clock className="size-4" aria-hidden="true" />
            {t("{time} left", { time: clock(left) })}
          </span>
        )}
      </div>
      {error && <Alert tone="danger" title={error} />}

      <ol className="flex flex-col gap-4">
        {questions.map((q) => {
          const a = answers[q.id];
          const st = status[q.id] ?? "idle";
          const groupName = `q-${q.id}`;
          return (
            <li key={q.id} className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-ink-200 bg-white p-5">
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-semibold text-ink-600">
                  {t("Question {n}", { n: q.position })} · {marksLabel(q.marks, t)}
                </p>
                <span className="inline-flex items-center gap-1 text-xs text-ink-600" aria-live="polite">
                  {st === "saving" && (
                    <>
                      <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> {t("Saving")}
                    </>
                  )}
                  {st === "saved" && (
                    <>
                      <Check className="size-3.5 text-success-700" aria-hidden="true" /> {t("Saved")}
                    </>
                  )}
                  {st === "error" && <span className="text-danger-700">{t("Not saved")}</span>}
                </span>
              </div>
              <div id={`${groupName}-stem`}>{q.stem}</div>

              {(q.type === "MCQ_SINGLE" || q.type === "TRUE_FALSE" || q.type === "MCQ_MULTI") && (
                <fieldset aria-describedby={`${groupName}-stem`} className="flex flex-col gap-2">
                  <legend className="sr-only">{q.type === "MCQ_MULTI" ? t("Choose every correct answer") : t("Choose one answer")}</legend>
                  {q.type === "MCQ_MULTI" && <p className="text-sm text-ink-600">{t("Choose every correct answer.")}</p>}
                  {q.options.map((o) => {
                    const checked = !!a && ("optionId" in a ? a.optionId === o.id : "optionIds" in a ? a.optionIds.includes(o.id) : false);
                    return (
                      <label
                        key={o.id}
                        className={cn(
                          "flex cursor-pointer items-center gap-3 rounded-[var(--radius-control)] border px-4 py-3 transition-colors",
                          checked ? "border-brand-600 bg-brand-50" : "border-ink-200 hover:bg-ink-50",
                        )}
                      >
                        <input
                          type={q.type === "MCQ_MULTI" ? "checkbox" : "radio"}
                          name={groupName}
                          checked={checked}
                          onChange={(e) => choose(q, o.id, e.target.checked)}
                          className="size-4 shrink-0 accent-brand-600"
                        />
                        <span className="flex-1">{o.content}</span>
                      </label>
                    );
                  })}
                </fieldset>
              )}

              {(q.type === "NUMERIC" || q.type === "EXPRESSION") && (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor={`${groupName}-input`} className="text-sm font-semibold text-ink-800">
                    {t("Your answer")}
                  </label>
                  <p className="text-xs text-ink-600">
                    {q.type === "NUMERIC" ? t("A number or fraction, e.g. 0.75 or 3/4.") : t("Type it like a calculator, e.g. 2x^2 + 3x or (x+1)(x-2).")}
                  </p>
                  <MathInput
                    id={`${groupName}-input`}
                    numeric={q.type === "NUMERIC"}
                    value={a && "text" in a ? a.text : ""}
                    onChange={(v) => {
                      setAnswers((cur) => ({ ...cur, [q.id]: { text: v } }));
                      saveSoon(q.id, { text: v });
                    }}
                    onBlur={() => {
                      const cur = answers[q.id];
                      if (cur) save(q.id, cur);
                    }}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ol>

      <div className="flex flex-col gap-2 rounded-[var(--radius-card)] border border-ink-200 bg-white p-5">
        <p className="text-sm text-ink-700">{t("Answers save as you go. When you submit, your quiz is marked straight away and you can’t change it.")}</p>
        <Button type="button" className="self-start" disabled={submitting} onClick={() => void submit()}>
          {submitting ? t("Submitting…") : t("Submit quiz")}
        </Button>
      </div>
    </div>
  );
}
