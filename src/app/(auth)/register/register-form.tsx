"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Checkbox, Input, Select } from "@/components/ui/input";
import { registerAction, type RegisterState } from "./actions";

const initial: RegisterState = { errors: {}, values: {} };

export function RegisterForm({ grades }: { grades: { level: number; name: string }[] }) {
  const [state, action, pending] = useActionState(registerAction, initial);
  const e = state.errors;
  const v = state.values;

  if (grades.length === 0) {
    return (
      <Alert tone="warning" title="Registration is not open yet">
        The academy has not opened any grades for registration. Please check back soon.
      </Alert>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-8" noValidate>
      {e.form && <Alert tone="danger" title={e.form} />}
      {Object.keys(e).length > 0 && !e.form && (
        <Alert tone="danger" title="Please check the highlighted fields." />
      )}

      <fieldset className="flex flex-col gap-5">
        <legend className="mb-4 text-lg font-bold">Student</legend>
        <Field label="Full name" required error={e.name}>
          {(p) => <Input {...p} name="name" autoComplete="name" defaultValue={v.name} />}
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Grade" required error={e.gradeLevel}>
            {(p) => (
              <Select {...p} key={state.attempt ?? 0} name="gradeLevel" defaultValue={v.gradeLevel ?? ""}>
                <option value="" disabled>
                  Select a grade
                </option>
                {grades.map((g) => (
                  <option key={g.level} value={g.level}>
                    {g.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Medium" required error={e.medium}>
            {(p) => (
              <Select {...p} key={state.attempt ?? 0} name="medium" defaultValue={v.medium ?? ""}>
                <option value="" disabled>
                  Select a medium
                </option>
                <option value="SINHALA">Sinhala</option>
                <option value="ENGLISH">English</option>
              </Select>
            )}
          </Field>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Date of birth" error={e.dateOfBirth}>
            {(p) => <Input {...p} name="dateOfBirth" type="date" defaultValue={v.dateOfBirth} />}
          </Field>
          <Field label="School" error={e.school}>
            {(p) => <Input {...p} name="school" defaultValue={v.school} />}
          </Field>
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-5">
        <legend className="mb-4 text-lg font-bold">Parent or guardian</legend>
        <Field label="Name" required error={e.guardianName}>
          {(p) => <Input {...p} name="guardianName" autoComplete="off" defaultValue={v.guardianName} />}
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Phone or WhatsApp" required error={e.guardianPhone}>
            {(p) => <Input {...p} name="guardianPhone" type="tel" inputMode="tel" defaultValue={v.guardianPhone} />}
          </Field>
          <Field label="Email" error={e.guardianEmail}>
            {(p) => <Input {...p} name="guardianEmail" type="email" defaultValue={v.guardianEmail} />}
          </Field>
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-5">
        <legend className="mb-4 text-lg font-bold">Login details</legend>
        <Field label="Email for logging in" required error={e.email} hint="Use an email the family checks.">
          {(p) => <Input {...p} name="email" type="email" autoComplete="email" defaultValue={v.email} />}
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Password" required error={e.password} hint="At least 8 characters.">
            {(p) => <Input {...p} name="password" type="password" autoComplete="new-password" />}
          </Field>
          <Field label="Confirm password" required error={e.confirmPassword}>
            {(p) => <Input {...p} name="confirmPassword" type="password" autoComplete="new-password" />}
          </Field>
        </div>
      </fieldset>

      <div className="flex flex-col gap-3">
        <Checkbox
          name="guardianConsent"
          label="I am the student's parent or guardian, or have their permission, and I consent to the academy storing the student's details to provide classes."
        />
        {e.guardianConsent && <p className="text-sm font-medium text-danger-700">{e.guardianConsent}</p>}
        <Checkbox name="acceptTerms" label="I accept the terms and conditions and the privacy policy." />
        {e.acceptTerms && <p className="text-sm font-medium text-danger-700">{e.acceptTerms}</p>}
        <p className="text-sm text-ink-500">
          Read the{" "}
          <Link href="/terms" target="_blank" className="font-semibold text-brand-700 hover:underline">
            terms and conditions
          </Link>{" "}
          and the{" "}
          <Link href="/privacy" target="_blank" className="font-semibold text-brand-700 hover:underline">
            privacy policy
          </Link>{" "}
          (opens in a new tab).
        </p>
      </div>

      <Button type="submit" block disabled={pending}>
        {pending ? "Registering…" : "Register"}
      </Button>
      <p className="text-center text-sm text-ink-500">
        Already registered?{" "}
        <Link href="/login" className="font-semibold text-brand-700 hover:underline">
          Log in
        </Link>
      </p>
    </form>
  );
}
