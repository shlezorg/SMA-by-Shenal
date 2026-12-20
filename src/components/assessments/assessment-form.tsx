"use client";

import { useActionState } from "react";
import { saveAssessmentAction, type AssessmentFormState } from "@/app/teacher/assessment-actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/input";

export interface AssessmentFormValues {
  id?: string;
  title: string;
  instructions: string;
  type: "QUIZ" | "EXAM" | "MOCK_EXAM";
  topicId: string;
  timeLimitMin: string;
  opensAt: string;
  closesAt: string;
  maxAttempts: string;
  passPercent: string;
  answerRelease: "AFTER_SUBMIT" | "AFTER_CLOSE" | "NEVER";
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
}

const initial: AssessmentFormState = { error: null };

export function AssessmentForm({
  courseId,
  topics,
  values,
  started = false,
}: {
  courseId: string;
  topics: { id: string; title: string; subject: { title: string } }[];
  values: AssessmentFormValues;
  /** Students have started it: time limit and shuffling are fixed. */
  started?: boolean;
}) {
  const [state, action, pending] = useActionState(saveAssessmentAction, initial);
  return (
    <form action={action} className="flex flex-col gap-5">
      <input type="hidden" name="courseId" value={courseId} />
      {values.id && <input type="hidden" name="assessmentId" value={values.id} />}
      {state.error && <Alert tone="danger" title={state.error} />}
      {state.saved && <Alert tone="success" title="Quiz settings saved." />}

      <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
        <Field label="Title" required>
          {(p) => <Input {...p} name="title" maxLength={160} defaultValue={values.title} />}
        </Field>
        <Field label="Kind">
          {(p) => (
            <Select {...p} name="type" defaultValue={values.type}>
              <option value="QUIZ">Quiz</option>
              <option value="EXAM">Exam</option>
              <option value="MOCK_EXAM">Mock exam</option>
            </Select>
          )}
        </Field>
      </div>
      <Field label="Topic" hint="Optional: the topic this quiz checks.">
        {(p) => (
          <Select {...p} name="topicId" defaultValue={values.topicId}>
            <option value="">Whole course</option>
            {topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.subject.title}: {t.title}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Instructions for students" hint="Optional. Markdown and $maths$ work.">
        {(p) => <Textarea {...p} name="instructions" rows={3} maxLength={4000} defaultValue={values.instructions} />}
      </Field>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Time limit (minutes)" hint={started ? "Fixed: students have started." : "Empty = no time limit."}>
          {(p) => <Input {...p} name="timeLimitMin" type="number" min={1} max={600} inputMode="numeric" defaultValue={values.timeLimitMin} readOnly={started} />}
        </Field>
        <Field label="Opens" hint="Sri Lanka time. Empty = open now.">
          {(p) => <Input {...p} name="opensAt" type="datetime-local" defaultValue={values.opensAt} />}
        </Field>
        <Field label="Closes" hint="Sri Lanka time. Empty = no deadline.">
          {(p) => <Input {...p} name="closesAt" type="datetime-local" defaultValue={values.closesAt} />}
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Attempts allowed" required>
          {(p) => <Input {...p} name="maxAttempts" type="number" min={1} max={10} inputMode="numeric" defaultValue={values.maxAttempts} />}
        </Field>
        <Field label="Pass mark (%)" hint="Optional.">
          {(p) => <Input {...p} name="passPercent" type="number" min={1} max={100} inputMode="numeric" defaultValue={values.passPercent} />}
        </Field>
        <Field label="Show correct answers">
          {(p) => (
            <Select {...p} name="answerRelease" defaultValue={values.answerRelease}>
              <option value="AFTER_SUBMIT">Straight after they submit</option>
              <option value="AFTER_CLOSE">After the closing time</option>
              <option value="NEVER">Never (score only)</option>
            </Select>
          )}
        </Field>
      </div>

      <div className="flex flex-col gap-2">
        {started ? (
          <>
            <input type="hidden" name="shuffleQuestions" value={values.shuffleQuestions ? "on" : ""} />
            <input type="hidden" name="shuffleOptions" value={values.shuffleOptions ? "on" : ""} />
            <p className="text-sm text-ink-600">
              Question order is {values.shuffleQuestions ? "shuffled" : "fixed"}; option order is {values.shuffleOptions ? "shuffled" : "fixed"}.
            </p>
          </>
        ) : (
          <>
            <Checkbox name="shuffleQuestions" defaultChecked={values.shuffleQuestions} label="Shuffle the question order for each student" />
            <Checkbox name="shuffleOptions" defaultChecked={values.shuffleOptions} label="Shuffle multiple-choice options" />
          </>
        )}
      </div>

      <Button type="submit" className="self-start" disabled={pending}>
        {pending ? "Saving…" : values.id ? "Save settings" : "Create quiz"}
      </Button>
    </form>
  );
}
