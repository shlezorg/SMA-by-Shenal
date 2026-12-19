"use client";

import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { RELATIONSHIPS } from "@/modules/accounts/relationships";
import { requestChildLinkAction, type LinkState } from "../actions";

const initial: LinkState = { ok: false, error: null };

export function LinkChildForm() {
  const [state, action, pending] = useActionState(requestChildLinkAction, initial);
  if (state.ok) {
    return (
      <Alert tone="success" title="Request sent">
        The academy will check it against your child’s registration. You’ll get a notification when it’s approved.
      </Alert>
    );
  }
  return (
    <form action={action} className="flex max-w-xl flex-col gap-4">
      {state.error && <Alert tone="danger" title={state.error} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Student code" required hint="Shown on your child's account page.">
          {(p) => <Input {...p} name="studentCode" autoComplete="off" className="uppercase" placeholder="SMA-26-AB12C" />}
        </Field>
        <Field label="Child's name" required hint="As registered, or their first name.">
          {(p) => <Input {...p} name="studentName" autoComplete="off" />}
        </Field>
      </div>
      <Field label="You are their" required>
        {(p) => (
          <Select {...p} name="relationship" defaultValue="">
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
      <Button type="submit" className="self-start" disabled={pending}>
        {pending ? "Sending…" : "Ask to link this child"}
      </Button>
    </form>
  );
}
