"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { contactAction, type ContactState } from "./actions";
import { useT } from "@/i18n/client";

const initial: ContactState = { sent: false, errors: {}, values: {} };

export function ContactForm({
  topics,
  defaultTopic,
}: {
  topics: { value: string; label: string }[];
  defaultTopic: string;
}) {
  const [state, action, pending] = useActionState(contactAction, initial);
  const t = useT();
  const e = state.errors;
  const v = state.values;

  if (state.sent) {
    return (
      <Alert tone="success" title={t("Thank you, your message has been sent.")} role="status">
        {t("The academy will reply to the email address you gave. If it is urgent, you can send another message with your phone number.")}
      </Alert>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-5" noValidate>
      {e.form && <Alert tone="danger" title={t(e.form)} />}
      {Object.keys(e).length > 0 && !e.form && <Alert tone="danger" title={t("Please check the highlighted fields.")} />}

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t("Your name")} required error={e.name && t(e.name)}>
          {(p) => <Input {...p} name="name" autoComplete="name" defaultValue={v.name} />}
        </Field>
        <Field label={t("Email")} required error={e.email && t(e.email)}>
          {(p) => <Input {...p} name="email" type="email" autoComplete="email" defaultValue={v.email} />}
        </Field>
        <Field label={t("Phone")} hint={t("Optional, if you would like a call back.")} error={e.phone && t(e.phone)}>
          {(p) => <Input {...p} name="phone" type="tel" autoComplete="tel" defaultValue={v.phone} />}
        </Field>
        <Field label={t("Topic")} required error={e.topic && t(e.topic)}>
          {(p) => (
            <Select {...p} name="topic" defaultValue={v.topic ?? defaultTopic}>
              {topics.map((tp) => (
                <option key={tp.value} value={tp.value}>
                  {t(tp.label)}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <Field label={t("Message")} required error={e.message && t(e.message)}>
        {(p) => <Textarea {...p} name="message" rows={6} maxLength={4000} defaultValue={v.message} />}
      </Field>

      {/* Honeypot for bots: hidden from people and assistive technology. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>
          {t("Leave this empty")}
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <p className="text-sm text-ink-500">
        {t("We use these details only to answer your message. See the")}{" "}
        <Link href="/privacy" className="font-semibold text-brand-700 underline underline-offset-4">
          {t("privacy policy")}
        </Link>
        .
      </p>
      <div>
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? t("Sending…") : t("Send message")}
        </Button>
      </div>
    </form>
  );
}
