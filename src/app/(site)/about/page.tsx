import type { Metadata } from "next";
import Image from "next/image";
import { BookOpenCheck, ClipboardCheck, Lightbulb, MonitorPlay, RefreshCw, ScrollText } from "lucide-react";
import { Container } from "@/components/layout/container";
import { SectionHeading } from "@/components/site/page-intro";
import { ButtonLink } from "@/components/ui/button";
import { site } from "@/config/site";
import { getT } from "@/i18n/server";

/** Rendered per request: the language comes from the visitor's cookie. */
export const instant = false;

export const metadata: Metadata = {
  title: `About ${site.educator.fullName}`,
  description: `${site.educator.fullName}, founder of Smart Maths Academy (SMA by Shenal): online mathematics for Grade 6 to Grade 11.`,
};

/** What the academy offers, as described by the academy. */
const approach = [
  { icon: BookOpenCheck, title: "Complete syllabus coverage", body: "Every topic of the school syllabus from Grade 6 to Grade 11 (O/L)." },
  { icon: Lightbulb, title: "Concept-based teaching", body: "Student-friendly, easy-to-understand lessons that build real understanding." },
  { icon: MonitorPlay, title: "Clear explanations", body: "Lessons taught with a digital screen and live camera." },
  { icon: ClipboardCheck, title: "Regular assessments", body: "Tests that track results and progress over the year." },
  { icon: RefreshCw, title: "Revision", body: "Structured revision before term tests and examinations." },
  { icon: ScrollText, title: "Past paper discussions", body: "Working through past examination papers together." },
];

export default async function AboutPage() {
  const { t } = await getT();
  return (
    <>
      <section className="border-b border-ink-100 bg-brand-50/60">
        <Container className="grid items-center gap-10 py-12 sm:py-16 md:grid-cols-[1fr_22rem] lg:grid-cols-[1fr_26rem]">
          <div className="flex flex-col items-start gap-4">
            <p className="text-sm font-semibold tracking-wide text-brand-700 uppercase">{t("About the academy")}</p>
            <h1 className="text-3xl leading-tight sm:text-4xl">
              Meet {site.educator.fullName}
              <span className="mt-2 block text-xl font-semibold text-ink-600 sm:text-2xl">
                {site.educator.role} – {site.legalName}
              </span>
            </h1>
            <div className="flex max-w-xl flex-col gap-4 text-lg leading-relaxed text-ink-600">
              <p>
                {site.educator.fullName} is the founder of Smart Maths Academy (SMA) and an undergraduate pursuing a BSc
                (Hons) in Software Engineering at the University of Bedfordshire.
              </p>
              <p>
                {t("Through SMA, he aims to make mathematics easier to understand through structured lessons, practical learning and examination-focused teaching.")}
              </p>
            </div>
            <div className="flex flex-wrap gap-3 pt-2">
              <ButtonLink href="/courses">{t("View courses")}</ButtonLink>
              <ButtonLink href="/contact" variant="secondary">
                Contact {site.educator.name}
              </ButtonLink>
            </div>
          </div>
          <div className="overflow-hidden rounded-[1.75rem] bg-ink-100 shadow-[var(--shadow-raised)]">
            <Image
              src={site.educator.photo.src}
              alt={site.educator.photo.alt}
              width={site.educator.photo.width}
              height={site.educator.photo.height}
              priority
              sizes="(min-width: 1024px) 26rem, (min-width: 768px) 22rem, 90vw"
              className="h-auto w-full"
            />
          </div>
        </Container>
      </section>

      <section aria-labelledby="approach-heading" className="py-14 sm:py-16">
        <Container className="flex flex-col gap-8">
          <SectionHeading id="approach-heading" title={t("What SMA offers")}>
            {t("Smart Maths Academy provides online mathematics education for students from Grade 6 to Grade 11.")}
          </SectionHeading>
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {approach.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex gap-4 rounded-[var(--radius-card)] border border-ink-200 bg-white p-6">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                  <Icon className="size-6" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="font-bold text-ink-900">{t(title)}</h3>
                  <p className="mt-1 leading-relaxed text-ink-600">{t(body)}</p>
                </div>
              </li>
            ))}
          </ul>
        </Container>
      </section>

      <section aria-labelledby="vision-heading" className="bg-brand-800 py-14 text-white sm:py-16">
        <Container className="flex flex-col gap-4">
          <h2 id="vision-heading" className="text-2xl text-white sm:text-[1.75rem]">
            {t("Our vision")}
          </h2>
          <p className="max-w-3xl text-lg leading-relaxed text-brand-100">
            {t("To create an engaging learning environment where students develop mathematical knowledge, logical thinking and confidence to achieve their academic goals.")}
          </p>
          <p className="text-xl font-extrabold text-white">{site.motto}</p>
        </Container>
      </section>
    </>
  );
}
