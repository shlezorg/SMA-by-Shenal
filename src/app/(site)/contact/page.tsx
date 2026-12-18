import type { Metadata } from "next";
import { Suspense } from "react";
import { Clock, Mail, MessageSquareText } from "lucide-react";
import { Container } from "@/components/layout/container";
import { PageIntro } from "@/components/site/page-intro";
import { ENQUIRY_TOPICS } from "@/modules/public/enquiries";
import { ContactForm } from "./contact-form";

export const metadata: Metadata = {
  title: "Contact",
  description: "Send a message to SMA by Shenal about classes, fees or your account.",
};

export default function ContactPage({ searchParams }: PageProps<"/contact">) {
  return (
    <>
      <PageIntro eyebrow="Contact" title="Send us a message">
        Ask about classes, fees, or a problem with your account. Parents and students are both welcome to write.
      </PageIntro>
      <Container className="grid gap-10 py-10 sm:py-14 lg:grid-cols-[1fr_20rem]">
        <div className="relative rounded-[var(--radius-card)] border border-ink-200 bg-white p-5 shadow-[var(--shadow-card)] sm:p-8">
          <Suspense fallback={<div className="h-96 animate-pulse rounded-lg bg-ink-50" aria-hidden="true" />}>
            <TopicForm searchParams={searchParams} />
          </Suspense>
        </div>
        <aside className="flex flex-col gap-5 text-ink-700">
          <div className="flex gap-3">
            <MessageSquareText className="mt-0.5 size-5 shrink-0 text-brand-600" aria-hidden="true" />
            <p>Your message goes straight to the academy team.</p>
          </div>
          <div className="flex gap-3">
            <Mail className="mt-0.5 size-5 shrink-0 text-brand-600" aria-hidden="true" />
            <p>We reply by email, or by phone if you leave a number.</p>
          </div>
          <div className="flex gap-3">
            <Clock className="mt-0.5 size-5 shrink-0 text-brand-600" aria-hidden="true" />
            <p>Already registered? Log in to see your account status first; it may answer your question.</p>
          </div>
        </aside>
      </Container>
    </>
  );
}

async function TopicForm({ searchParams }: { searchParams: PageProps<"/contact">["searchParams"] }) {
  const { topic } = await searchParams;
  const defaultTopic = ENQUIRY_TOPICS.some((t) => t.value === topic) ? (topic as string) : "GENERAL";
  return <ContactForm topics={ENQUIRY_TOPICS} defaultTopic={defaultTopic} />;
}
