"use client";

import Link from "next/link";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth/client";

export function ForgotForm() {
  const [state, setState] = useState<"idle" | "pending" | "sent" | "limited" | "failed">("idle");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setState("pending");
    const email = String(new FormData(e.currentTarget).get("email") ?? "").trim();
    const { error } = await authClient.requestPasswordReset({ email, redirectTo: "/reset-password" });
    if (!error) setState("sent");
    else setState(error.status === 429 ? "limited" : "failed");
  }

  if (state === "sent") {
    return (
      <Alert tone="success" title="Check your email">
        If an account uses that address, a reset link is on its way. It works for one hour.
      </Alert>
    );
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
      {state === "limited" && <Alert tone="danger" title="Too many requests. Try again in a few minutes." />}
      {state === "failed" && <Alert tone="danger" title="We couldn’t send the email. Please try again later." />}
      <Field label="Email" required>
        {(p) => <Input {...p} name="email" type="email" autoComplete="email" />}
      </Field>
      <Button type="submit" block disabled={state === "pending"}>
        {state === "pending" ? "Sending…" : "Send reset link"}
      </Button>
      <p className="text-center text-sm">
        <Link href="/login" className="font-semibold text-brand-700 hover:underline">
          Back to log in
        </Link>
      </p>
    </form>
  );
}
