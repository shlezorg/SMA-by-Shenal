import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";

export interface PlanFormValues {
  id: string;
  name: string;
  description: string | null;
  amountMinor: number;
  interval: string;
  intervalCount: number;
  trialDays: number;
  courseId: string | null;
  gradeId: string | null;
  medium: string | null;
}

function rupees(minor: number) {
  return minor % 100 === 0 ? String(minor / 100) : (minor / 100).toFixed(2);
}

export function PlanForm({
  action,
  courses,
  grades,
  values,
  submit,
  locked,
}: {
  action: (form: FormData) => Promise<void>;
  courses: { id: string; title: string }[];
  grades: { id: string; name: string }[];
  values?: PlanFormValues;
  submit: string;
  /** Price and period can't change once the plan has payments. */
  locked?: boolean;
}) {
  return (
    <form action={action} className="flex flex-col gap-4">
      {values && <input type="hidden" name="id" value={values.id} />}
      <input type="hidden" name="back" value="/admin/fees" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Plan name" required>
          {(p) => <Input {...p} name="name" defaultValue={values?.name} maxLength={120} placeholder="Grade 9 monthly fee" />}
        </Field>
        <Field label="Course" hint="Or leave empty and choose a grade for a grade-wide plan.">
          {(p) => (
            <Select {...p} name="courseId" defaultValue={values?.courseId ?? ""}>
              <option value="">Not linked to one course</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Grade">
          {(p) => (
            <Select {...p} name="gradeId" defaultValue={values?.gradeId ?? ""}>
              <option value="">Any grade</option>
              {grades.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Medium">
          {(p) => (
            <Select {...p} name="medium" defaultValue={values?.medium ?? ""}>
              <option value="">Any medium</option>
              <option value="SINHALA">Sinhala medium</option>
              <option value="ENGLISH">English medium</option>
            </Select>
          )}
        </Field>
        <Field label="Fee (Rs.)" required hint={locked ? "Locked: this plan already has payments." : undefined}>
          {(p) => <Input {...p} name="amount" inputMode="decimal" defaultValue={values ? rupees(values.amountMinor) : ""} placeholder="1500" readOnly={locked} />}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Billed">
            {(p) => (
              <Select {...p} name="interval" defaultValue={values?.interval ?? "MONTH"} disabled={locked}>
                <option value="MONTH">Monthly</option>
                <option value="WEEK">Weekly</option>
                <option value="YEAR">Yearly</option>
                <option value="ONE_TIME">One time</option>
              </Select>
            )}
          </Field>
          <Field label="Every">
            {(p) => <Input {...p} name="intervalCount" type="number" min={1} max={12} defaultValue={values?.intervalCount ?? 1} readOnly={locked} />}
          </Field>
        </div>
        {locked && values && <input type="hidden" name="interval" value={values.interval} />}
        <Field label="Free trial days" hint="0 for none.">
          {(p) => <Input {...p} name="trialDays" type="number" min={0} max={60} defaultValue={values?.trialDays ?? 0} />}
        </Field>
      </div>
      <Field label="Description" hint="Optional. Shown on the Fees page.">
        {(p) => <Textarea {...p} name="description" rows={2} maxLength={500} defaultValue={values?.description ?? ""} />}
      </Field>
      <Button type="submit" variant="secondary" className="self-start">
        {submit}
      </Button>
    </form>
  );
}
