"use client";

import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { RELATIONSHIPS } from "@/modules/accounts/relationships";
import { requestChildLinkAction, type LinkState } from "../actions";
import { useT } from "@/i18n/client";

const initial: LinkState = { ok: false, error: null };

export function LinkChildForm() {
  const t = useT();
  const [state, action, pending] = useActionState(requestChildLinkAction, initial);
  if (state.ok) {
    return (
      <Alert tone="success" title={t("Request sent")}>
        {t("The academy will check it against your child’s registration. You’ll get a notification when it’s approved.")}
      </Alert>
    );
  }
  return (
    <form action={action} className="flex max-w-xl flex-col gap-4">
      {state.error && <Alert tone="danger" title={state.error} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("Student code")} required hint={t("Shown on your child's account page.")}>
          {(p) => <Input {...p} name="studentCode" autoComplete="off" className="uppercase" placeholder="SMA-26-AB12C" />}
        </Field>
        <Field label={t("Child's name")} required hint={t("As registered, or their first name.")}>
          {(p) => <Input {...p} name="studentName" autoComplete="off" />}
        </Field>
      </div>
      <Field label={t("You are their")} required>
        {(p) => (
          <Select {...p} name="relationship" defaultValue="">
            <option value="" disabled>
              {t("Choose one")}
            </option>
            {Object.entries(RELATIONSHIPS).map(([k, label]) => (
              <option key={k} value={k}>
                {t(label)}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Button type="submit" className="self-start" disabled={pending}>
        {pending ? t("Sending…") : t("Ask to link this child")}
      </Button>
    </form>
  );
}
