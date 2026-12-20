"use client";

import { Plus, Trash2 } from "lucide-react";
import { useActionState, useDeferredValue, useState } from "react";
import { saveQuestionAction, type QuestionFormState } from "@/app/teacher/assessment-actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { RichText } from "@/components/ui/rich-text";
import { MathInput } from "./math-input";

type QType = "MCQ_SINGLE" | "MCQ_MULTI" | "TRUE_FALSE" | "NUMERIC" | "EXPRESSION";
const TYPES: { value: QType; label: string }[] = [
  { value: "MCQ_SINGLE", label: "Multiple choice (one answer)" },
  { value: "MCQ_MULTI", label: "Multiple choice (several answers)" },
  { value: "TRUE_FALSE", label: "True or false" },
  { value: "NUMERIC", label: "Number answer" },
  { value: "EXPRESSION", label: "Maths expression" },
];

export interface QuestionFormValues {
  id?: string;
  type: QType;
  topicId: string;
  stem: string;
  explanation: string;
  difficulty: "EASY" | "MEDIUM" | "HARD" | "CHALLENGE";
  marks: string;
  options: { content: string; isCorrect: boolean }[];
  trueFalseAnswer: "" | "true" | "false";
  numericAnswer: string;
  tolerance: string;
  expressionAnswer: string;
}

const initial: QuestionFormState = { error: null };

export function QuestionForm({
  courseId,
  topics,
  values,
}: {
  courseId: string;
  topics: { id: string; title: string; subject: { title: string } }[];
  values: QuestionFormValues;
}) {
  const [state, action, pending] = useActionState(saveQuestionAction, initial);
  const [type, setType] = useState<QType>(values.type);
  const [stem, setStem] = useState(values.stem);
  const [options, setOptions] = useState(values.options.length ? values.options : [{ content: "", isCorrect: true }, { content: "", isCorrect: false }]);
  const [expression, setExpression] = useState(values.expressionAnswer);
  const [numeric, setNumeric] = useState(values.numericAnswer);
  const preview = useDeferredValue(stem);
  const choice = type === "MCQ_SINGLE" || type === "MCQ_MULTI";

  function setOption(i: number, patch: Partial<{ content: string; isCorrect: boolean }>) {
    setOptions((cur) =>
      cur.map((o, j) => {
        if (j === i) return { ...o, ...patch };
        // One correct answer only: ticking one clears the others.
        if (type === "MCQ_SINGLE" && patch.isCorrect) return { ...o, isCorrect: false };
        return o;
      }),
    );
  }

  return (
    <form action={action} className="flex flex-col gap-6">
      <input type="hidden" name="courseId" value={courseId} />
      {values.id && <input type="hidden" name="questionId" value={values.id} />}
      <input type="hidden" name="options" value={JSON.stringify(choice ? options : [])} />
      {state.error && <Alert tone="danger" title={state.error} />}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Question type" required>
          {(p) => (
            <Select {...p} name="type" value={type} onChange={(e) => setType(e.target.value as QType)}>
              {TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Topic" required>
          {(p) => (
            <Select {...p} name="topicId" defaultValue={values.topicId}>
              <option value="" disabled>
                Choose a topic
              </option>
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.subject.title}: {t.title}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Field label="Question" required hint={<>Markdown and maths: write maths between dollar signs, e.g. <code>Solve $2x + 3 = 11$</code>.</>}>
          {(p) => <Textarea {...p} name="stem" rows={6} maxLength={4000} value={stem} onChange={(e) => setStem(e.target.value)} />}
        </Field>
        <div className="flex flex-col gap-1.5">
          <p className="text-sm font-semibold text-ink-800">Preview</p>
          <div className="min-h-32 rounded-[var(--radius-control)] border border-ink-200 bg-white p-4">
            {preview.trim() ? <RichText source={preview} /> : <p className="text-sm text-ink-500">The question appears here as students will see it.</p>}
          </div>
        </div>
      </div>

      {choice && (
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-1 text-sm font-semibold text-ink-800">
            Options <span className="font-normal text-ink-600">({type === "MCQ_SINGLE" ? "tick the one correct answer" : "tick every correct answer"}; maths with $…$ works here too)</span>
          </legend>
          {options.map((o, i) => (
            <div key={i} className="flex items-center gap-3">
              <input
                type={type === "MCQ_SINGLE" ? "radio" : "checkbox"}
                name="correct-mark"
                checked={o.isCorrect}
                onChange={(e) => setOption(i, { isCorrect: e.target.checked })}
                aria-label={`Option ${i + 1} is correct`}
                className="size-5 accent-success-700"
              />
              <Input aria-label={`Option ${i + 1}`} value={o.content} maxLength={500} onChange={(e) => setOption(i, { content: e.target.value })} />
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Remove option ${i + 1}`}
                disabled={options.length <= 2}
                onClick={() => setOptions((cur) => cur.filter((_, j) => j !== i))}
              >
                <Trash2 aria-hidden="true" />
              </Button>
            </div>
          ))}
          <Button variant="secondary" size="sm" className="self-start" disabled={options.length >= 8} onClick={() => setOptions((cur) => [...cur, { content: "", isCorrect: false }])}>
            <Plus aria-hidden="true" />
            Add option
          </Button>
        </fieldset>
      )}

      {type === "TRUE_FALSE" && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-semibold text-ink-800">Correct answer</legend>
          {(["true", "false"] as const).map((v) => (
            <label key={v} className="inline-flex items-center gap-2">
              <input type="radio" name="trueFalseAnswer" value={v} defaultChecked={values.trueFalseAnswer === v} className="size-4 accent-brand-600" />
              {v === "true" ? "True" : "False"}
            </label>
          ))}
        </fieldset>
      )}

      {type === "NUMERIC" && (
        <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
          <Field label="Correct answer" required hint="A number or fraction, e.g. 0.75, -12 or 3/4. Students may type any equal value.">
            {(p) => (
              <>
                <input type="hidden" name="numericAnswer" value={numeric} />
                <MathInput id={p.id} describedBy={p["aria-describedby"]} value={numeric} onChange={setNumeric} numeric />
              </>
            )}
          </Field>
          <Field label="Allowed difference" hint="0 = exact. 0.01 accepts 3.14 for 3.141.">
            {(p) => <Input {...p} name="tolerance" type="number" min={0} step="any" inputMode="decimal" defaultValue={values.tolerance || "0"} />}
          </Field>
        </div>
      )}

      {type === "EXPRESSION" && (
        <Field
          label="Correct answer"
          required
          hint="Type it like a calculator: 2x^2 + 3x, (x+1)(x-2), sqrt(x)/2. Any equivalent answer is accepted: 2(x+3) and 2x+6 both count."
        >
          {(p) => (
            <>
              <input type="hidden" name="expressionAnswer" value={expression} />
              <MathInput id={p.id} describedBy={p["aria-describedby"]} value={expression} onChange={setExpression} />
            </>
          )}
        </Field>
      )}

      <Field label="Worked solution or explanation" hint="Optional. Shown with the correct answer when results are released. Markdown and $maths$ work.">
        {(p) => <Textarea {...p} name="explanation" rows={4} maxLength={4000} defaultValue={values.explanation} />}
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Difficulty">
          {(p) => (
            <Select {...p} name="difficulty" defaultValue={values.difficulty}>
              <option value="EASY">Easy</option>
              <option value="MEDIUM">Medium</option>
              <option value="HARD">Hard</option>
              <option value="CHALLENGE">Challenge</option>
            </Select>
          )}
        </Field>
        <Field label="Marks" required>
          {(p) => <Input {...p} name="marks" type="number" min={0.5} max={100} step={0.5} inputMode="decimal" defaultValue={values.marks} />}
        </Field>
      </div>

      <div className="flex flex-wrap gap-3">
        <Button type="submit" name="intent" value="publish" disabled={pending}>
          {pending ? "Saving…" : "Save and publish"}
        </Button>
        <Button type="submit" name="intent" value="draft" variant="secondary" disabled={pending}>
          Save as draft
        </Button>
      </div>
      <p className="text-sm text-ink-600">Only published questions can be added to quizzes.</p>
    </form>
  );
}
