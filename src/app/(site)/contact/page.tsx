import type { Metadata } from "next";
import { Suspense } from "react";
import { MessageSquareText, Phone } from "lucide-react";
import { FacebookIcon } from "@/components/site/brand-icons";
import { site } from "@/config/site";
import { Container } from "@/components/layout/container";
import { PageIntro } from "@/components/site/page-intro";
import { ENQUIRY_TOPICS } from "@/modules/public/enquiries";
import { ContactForm } from "./contact-form";
import { getT } from "@/i18n/server";

/** Rendered per request: the language comes from the visitor's cookie. */
export const instant = false;

export const metadata: Metadata = {
  title: "Contact",
  description: "Send a message to SMA by Shenal about classes, fees or your account.",
};

export default async function ContactPage({ searchParams }: PageProps<"/contact">) {
  const { t } = await getT();
  return (
    <>
      <PageIntro eyebrow="Contact" title={t("Send us a message")}>
        {t("Ask about classes, fees, or a problem with your account. Parents and students are both welcome to write.")}
      </PageIntro>
      <Container className="grid gap-10 py-10 sm:py-14 lg:grid-cols-[1fr_20rem]">
        <div className="relative rounded-[var(--radius-card)] border border-ink-200 bg-white p-5 shadow-[var(--shadow-card)] sm:p-8">
          <Suspense fallback={<div className="h-96 animate-pulse rounded-lg bg-ink-50" aria-hidden="true" />}>
            <TopicForm searchParams={searchParams} />
          </Suspense>
        </div>
        <aside className="flex flex-col gap-6 text-ink-700" aria-label={t("Other ways to reach us")}>
          <div className="flex flex-col gap-1">
            <p className="flex items-center gap-2 font-semibold text-ink-900">
              <Phone className="size-5 text-brand-600" aria-hidden="true" />
              {t("Phone or WhatsApp")}
            </p>
            <a href={site.contact.phoneHref} className="text-lg font-semibold text-brand-700 hover:underline">
              {site.contact.phoneDisplay}
            </a>
            <a href={site.contact.whatsappHref} target="_blank" rel="noopener noreferrer" className="text-sm text-brand-700 hover:underline">
              {t("Message on WhatsApp")}
            </a>
          </div>
          <div className="flex flex-col gap-1">
            <p className="flex items-center gap-2 font-semibold text-ink-900">
              <FacebookIcon className="size-5 text-brand-600" />
              Facebook
            </p>
            <a href={site.contact.facebookHref} target="_blank" rel="noopener noreferrer" className="text-brand-700 hover:underline">
              {site.contact.facebookName}
            </a>
          </div>
          <div className="flex gap-3 border-t border-ink-100 pt-5">
            <MessageSquareText className="mt-0.5 size-5 shrink-0 text-brand-600" aria-hidden="true" />
            <p>{t("Messages sent with this form go straight to the academy team, and we reply by email or phone.")}</p>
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
