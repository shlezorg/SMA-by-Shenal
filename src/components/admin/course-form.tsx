import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/input";

export interface CourseFormValues {
  id?: string;
  title: string;
  slug: string;
  gradeId: string;
  medium: string;
  summary: string | null;
  description: string | null;
  isFree: boolean;
}

/** Course details form, shared by "new course" and "edit course". */
export function CourseForm({
  action,
  back,
  grades,
  values,
  submit,
}: {
  action: (form: FormData) => Promise<void>;
  back: string;
  grades: { id: string; name: string; isActive: boolean }[];
  values?: CourseFormValues;
  submit: string;
}) {
  return (
    <form action={action} className="flex max-w-2xl flex-col gap-4">
      {values?.id && <input type="hidden" name="id" value={values.id} />}
      <input type="hidden" name="back" value={back} />
      <Field label="Course title" required>
        {(p) => <Input {...p} name="title" defaultValue={values?.title} minLength={3} maxLength={160} placeholder="Grade 9 Mathematics (Sinhala medium)" />}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Grade" required>
          {(p) => (
            <Select {...p} name="gradeId" defaultValue={values?.gradeId ?? ""}>
              <option value="" disabled>
                Choose a grade
              </option>
              {grades.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                  {g.isActive ? "" : " (inactive)"}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Medium" required>
          {(p) => (
            <Select {...p} name="medium" defaultValue={values?.medium ?? ""}>
              <option value="" disabled>
                Choose a medium
              </option>
              <option value="SINHALA">Sinhala medium</option>
              <option value="ENGLISH">English medium</option>
            </Select>
          )}
        </Field>
      </div>
      <Field label="Short summary" hint="One or two sentences for course cards. Optional.">
        {(p) => <Textarea {...p} name="summary" rows={2} maxLength={300} defaultValue={values?.summary ?? ""} />}
      </Field>
      <Field label="Full description" hint="Shown on the public course page. Optional.">
        {(p) => <Textarea {...p} name="description" rows={6} maxLength={5000} defaultValue={values?.description ?? ""} />}
      </Field>
      <Field label="Web address" hint={values ? "Changing it breaks links people have saved." : "Leave empty to make one from the title."}>
        {(p) => (
          <div className="flex items-center gap-2">
            <span className="text-sm text-ink-500">/courses/</span>
            <Input {...p} name="slug" defaultValue={values?.slug ?? ""} maxLength={80} pattern="[a-z0-9]+(-[a-z0-9]+)*" />
          </div>
        )}
      </Field>
      <Checkbox name="isFree" defaultChecked={values?.isFree ?? false} label="Free course: students join straight away, without approval" />
      <Button type="submit" className="self-start">
        {submit}
      </Button>
    </form>
  );
}
