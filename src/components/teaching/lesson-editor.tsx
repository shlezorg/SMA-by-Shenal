"use client";

import { useActionState, useDeferredValue, useState } from "react";
import { updateLessonAction, type LessonFormState } from "@/app/teacher/actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Checkbox, Input, Textarea } from "@/components/ui/input";
import { RichText } from "@/components/ui/rich-text";

const initial: LessonFormState = { saved: false, error: null };

/**
 * Lesson details with a live preview of the notes, rendered by the same
 * Markdown + KaTeX component students see. Saving keeps the text on an error.
 */
export function LessonEditor({
  lesson,
}: {
  lesson: { id: string; title: string; description: string | null; isPreview: boolean; durationMin: number | null };
}) {
  const [state, action, pending] = useActionState(updateLessonAction, initial);
  const [notes, setNotes] = useState(lesson.description ?? "");
  const [dirty, setDirty] = useState(false);
  const preview = useDeferredValue(notes);

  return (
    <form
      action={action}
      onChange={() => setDirty(true)}
      onSubmit={() => setDirty(false)}
      className="flex flex-col gap-5"
    >
      <input type="hidden" name="id" value={lesson.id} />
      <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
        <Field label="Lesson title" required>
          {(p) => <Input {...p} name="title" defaultValue={lesson.title} minLength={2} maxLength={160} />}
        </Field>
        <Field label="Length (minutes)" hint="Optional">
          {(p) => <Input {...p} name="durationMin" type="number" min={1} max={600} step={1} inputMode="numeric" defaultValue={lesson.durationMin ?? ""} />}
        </Field>
      </div>
      <Checkbox name="isPreview" defaultChecked={lesson.isPreview} label="Free preview: students who haven’t joined the course can open this lesson" />

      <div className="grid gap-4 lg:grid-cols-2">
        <Field
          label="Lesson notes"
          hint={
            <>
              Markdown is supported. Write maths between dollar signs: <code>$x^2 + 3x = 10$</code> inline, or{" "}
              <code>$$\frac{"{a}{b}"}$$</code> on its own line.
            </>
          }
        >
          {(p) => (
            <Textarea
              {...p}
              name="description"
              rows={18}
              maxLength={50000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="font-mono text-sm"
            />
          )}
        </Field>
        <div className="flex flex-col gap-1.5">
          <p className="text-sm font-semibold text-ink-800" id="preview-label">
            Preview, as students see it
          </p>
          <div aria-labelledby="preview-label" className="min-h-40 rounded-[var(--radius-control)] border border-ink-200 bg-white p-4" data-testid="lesson-preview">
            {preview.trim() ? <RichText source={preview} /> : <p className="text-sm text-ink-500">Nothing written yet.</p>}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save lesson"}
        </Button>
        {!pending && state.saved && !dirty && <span className="text-sm font-medium text-success-700" role="status">Saved.</span>}
        {!pending && dirty && <span className="text-sm text-ink-500">Unsaved changes</span>}
      </div>
      {state.error && <Alert tone="danger" title={state.error} />}
    </form>
  );
}
