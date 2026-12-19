"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Checkbox, Input, Select } from "@/components/ui/input";
import { RELATIONSHIPS } from "@/modules/accounts/relationships";
import { registerParentAction, type ParentRegisterState } from "./actions";

const initial: ParentRegisterState = { errors: {}, values: {} };

export function ParentRegisterForm() {
  const [state, action, pending] = useActionState(registerParentAction, initial);
  const e = state.errors;
  const v = state.values;
  return (
    <form action={action} className="flex flex-col gap-8" noValidate>
      {e.form && <Alert tone="danger" title={e.form} />}
      {Object.keys(e).length > 0 && !e.form && <Alert tone="danger" title="Please check the highlighted fields." />}

      <fieldset className="flex flex-col gap-5">
        <legend className="mb-4 text-lg font-bold">You</legend>
        <Field label="Your full name" required error={e.name}>
          {(p) => <Input {...p} name="name" autoComplete="name" defaultValue={v.name} />}
        </Field>
        <Field label="Phone or WhatsApp" required error={e.phone} hint="The academy may call to confirm you are the student's parent or guardian.">
          {(p) => <Input {...p} name="phone" type="tel" inputMode="tel" autoComplete="tel" defaultValue={v.phone} />}
        </Field>
      </fieldset>

      <fieldset className="flex flex-col gap-5">
        <legend className="mb-4 text-lg font-bold">Your child</legend>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Student code" required error={e.studentCode} hint="Shown on your child's account page, e.g. SMA-26-AB12C.">
            {(p) => <Input {...p} name="studentCode" autoComplete="off" defaultValue={v.studentCode} className="uppercase" />}
          </Field>
          <Field label="Child's name" required error={e.studentName} hint="As they registered, or their first name.">
            {(p) => <Input {...p} name="studentName" autoComplete="off" defaultValue={v.studentName} />}
          </Field>
        </div>
        <Field label="You are their" required error={e.relationship}>
          {(p) => (
            <Select {...p} key={state.attempt ?? 0} name="relationship" defaultValue={v.relationship ?? ""}>
              <option value="" disabled>
                Choose one
              </option>
              {Object.entries(RELATIONSHIPS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </fieldset>

      <fieldset className="flex flex-col gap-5">
        <legend className="mb-4 text-lg font-bold">Login details</legend>
        <Field label="Email for logging in" required error={e.email}>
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
        <Checkbox key={state.attempt ?? 0} name="acceptTerms" defaultChecked={v.acceptTerms === "on"} label="I accept the terms and conditions and the privacy policy." />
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
        {pending ? "Sending…" : "Create parent account"}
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
