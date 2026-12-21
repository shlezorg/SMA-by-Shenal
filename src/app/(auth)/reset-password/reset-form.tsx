"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth/client";
import { useT } from "@/i18n/client";

export function ResetForm({ token }: { token: string }) {
  const router = useRouter();
  const t = useT();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const password = String(form.get("password") ?? "");
    if (password.length < 8) return setError(t("Use at least 8 characters."));
    if (password !== form.get("confirmPassword")) return setError(t("The passwords do not match."));
    setPending(true);
    const { error } = await authClient.resetPassword({ newPassword: password, token });
    setPending(false);
    if (error) {
      setError(error.status === 429 ? t("Too many attempts. Try again later.") : t("This reset link is invalid or has expired."));
      return;
    }
    router.replace("/login?reset=1");
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
      {error && <Alert tone="danger" title={error} />}
      <Field label={t("New password")} required hint={t("At least 8 characters.")}>
        {(p) => <Input {...p} name="password" type="password" autoComplete="new-password" />}
      </Field>
      <Field label={t("Confirm new password")} required>
        {(p) => <Input {...p} name="confirmPassword" type="password" autoComplete="new-password" />}
      </Field>
      <Button type="submit" block disabled={pending}>
        {pending ? t("Saving…") : t("Save new password")}
      </Button>
    </form>
  );
}
