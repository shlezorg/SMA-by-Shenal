"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth/client";
import { useT } from "@/i18n/client";

export function LoginForm({ next, passwordWasReset }: { next: string; passwordWasReset: boolean }) {
  const router = useRouter();
  const t = useT();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setPending(true);
    const form = new FormData(e.currentTarget);
    const { error } = await authClient.signIn.email({
      email: String(form.get("email") ?? "").trim(),
      password: String(form.get("password") ?? ""),
    });
    setPending(false);
    if (error) {
      setError(
        error.status === 429
          ? t("Too many attempts. Wait a minute and try again.")
          : t("The email or password is incorrect."),
      );
      return;
    }
    router.replace(next);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
      {passwordWasReset && <Alert tone="success" title={t("Password changed")}>{t("Log in with your new password.")}</Alert>}
      {error && <Alert tone="danger" title={error} />}
      <Field label={t("Email")} required>
        {(p) => <Input {...p} name="email" type="email" autoComplete="email" inputMode="email" />}
      </Field>
      <Field label={t("Password")} required>
        {(p) => <Input {...p} name="password" type="password" autoComplete="current-password" />}
      </Field>
      <div className="flex justify-end text-sm">
        <Link href="/forgot-password" className="font-medium text-brand-700 hover:underline">
          {t("Forgot your password?")}
        </Link>
      </div>
      <Button type="submit" block disabled={pending}>
        {pending ? t("Logging in…") : t("Log in")}
      </Button>
      <p className="text-center text-sm text-ink-500">
        {t("New to SMA?")}{" "}
        <Link href="/register" className="font-semibold text-brand-700 hover:underline">
          {t("Register a student")}
        </Link>{" "}
        {t("or")}{" "}
        <Link href="/register/parent" className="font-semibold text-brand-700 hover:underline">
          {t("create a parent account")}
        </Link>
      </p>
    </form>
  );
}
