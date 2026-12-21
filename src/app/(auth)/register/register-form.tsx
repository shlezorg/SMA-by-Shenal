"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Checkbox, Input, Select } from "@/components/ui/input";
import { registerAction, type RegisterState } from "./actions";
import { useT } from "@/i18n/client";

const initial: RegisterState = { errors: {}, values: {} };

export function RegisterForm({ grades }: { grades: { level: number; name: string }[] }) {
  const [state, action, pending] = useActionState(registerAction, initial);
  const t = useT();
  const e = state.errors;
  const v = state.values;

  if (grades.length === 0) {
    return (
      <Alert tone="warning" title={t("Registration is not open yet")}>
        {t("The academy has not opened any grades for registration. Please check back soon.")}
      </Alert>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-8" noValidate>
      {e.form && <Alert tone="danger" title={t(e.form)} />}
      {Object.keys(e).length > 0 && !e.form && (
        <Alert tone="danger" title={t("Please check the highlighted fields.")} />
      )}

      <fieldset className="flex flex-col gap-5">
        <legend className="mb-4 text-lg font-bold">{t("Student")}</legend>
        <Field label={t("Full name")} required error={e.name && t(e.name)}>
          {(p) => <Input {...p} name="name" autoComplete="name" defaultValue={v.name} />}
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={t("Grade")} required error={e.gradeLevel && t(e.gradeLevel)}>
            {(p) => (
              <Select {...p} key={state.attempt ?? 0} name="gradeLevel" defaultValue={v.gradeLevel ?? ""}>
                <option value="" disabled>
                  {t("Select a grade")}
                </option>
                {grades.map((g) => (
                  <option key={g.level} value={g.level}>
                    {g.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={t("Medium")} required error={e.medium && t(e.medium)}>
            {(p) => (
              <Select {...p} key={state.attempt ?? 0} name="medium" defaultValue={v.medium ?? ""}>
                <option value="" disabled>
                  {t("Select a medium")}
                </option>
                <option value="SINHALA">{t("Sinhala")}</option>
                <option value="ENGLISH">{t("English")}</option>
              </Select>
            )}
          </Field>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={t("Date of birth")} error={e.dateOfBirth && t(e.dateOfBirth)}>
            {(p) => <Input {...p} name="dateOfBirth" type="date" defaultValue={v.dateOfBirth} />}
          </Field>
          <Field label={t("School")} error={e.school && t(e.school)}>
            {(p) => <Input {...p} name="school" defaultValue={v.school} />}
          </Field>
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-5">
        <legend className="mb-4 text-lg font-bold">{t("Parent or guardian")}</legend>
        <Field label={t("Name")} required error={e.guardianName && t(e.guardianName)}>
          {(p) => <Input {...p} name="guardianName" autoComplete="off" defaultValue={v.guardianName} />}
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={t("Phone or WhatsApp")} required error={e.guardianPhone && t(e.guardianPhone)}>
            {(p) => <Input {...p} name="guardianPhone" type="tel" inputMode="tel" defaultValue={v.guardianPhone} />}
          </Field>
          <Field label={t("Email")} error={e.guardianEmail && t(e.guardianEmail)}>
            {(p) => <Input {...p} name="guardianEmail" type="email" defaultValue={v.guardianEmail} />}
          </Field>
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-5">
        <legend className="mb-4 text-lg font-bold">{t("Login details")}</legend>
        <Field label={t("Email for logging in")} required error={e.email && t(e.email)} hint={t("Use an email the family checks.")}>
          {(p) => <Input {...p} name="email" type="email" autoComplete="email" defaultValue={v.email} />}
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={t("Password")} required error={e.password && t(e.password)} hint={t("At least 8 characters.")}>
            {(p) => <Input {...p} name="password" type="password" autoComplete="new-password" />}
          </Field>
          <Field label={t("Confirm password")} required error={e.confirmPassword && t(e.confirmPassword)}>
            {(p) => <Input {...p} name="confirmPassword" type="password" autoComplete="new-password" />}
          </Field>
        </div>
      </fieldset>

      <div className="flex flex-col gap-3">
        <Checkbox
          name="guardianConsent"
          label={t("I am the student's parent or guardian, or have their permission, and I consent to the academy storing the student's details to provide classes.")}
        />
        {e.guardianConsent && <p className="text-sm font-medium text-danger-700">{t(e.guardianConsent)}</p>}
        <Checkbox name="acceptTerms" label={t("I accept the terms and conditions and the privacy policy.")} />
        {e.acceptTerms && <p className="text-sm font-medium text-danger-700">{t(e.acceptTerms)}</p>}
        <p className="text-sm text-ink-500">
          {t("Read the")}{" "}
          <Link href="/terms" target="_blank" className="font-semibold text-brand-700 hover:underline">
            {t("terms and conditions")}
          </Link>{" "}
          {t("and the")}{" "}
          <Link href="/privacy" target="_blank" className="font-semibold text-brand-700 hover:underline">
            {t("privacy policy")}
          </Link>{" "}
          {t("(opens in a new tab).")}
        </p>
      </div>

      <Button type="submit" block disabled={pending}>
        {pending ? t("Registering…") : t("Register")}
      </Button>
      <p className="text-center text-sm text-ink-500">
        {t("Already registered?")}{" "}
        <Link href="/login" className="font-semibold text-brand-700 hover:underline">
          {t("Log in")}
        </Link>
      </p>
    </form>
  );
}
