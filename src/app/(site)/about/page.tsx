import type { Metadata } from "next";
import Image from "next/image";
import { BookOpenCheck, Footprints, Lightbulb, Target } from "lucide-react";
import { Container } from "@/components/layout/container";
import { SectionHeading } from "@/components/site/page-intro";
import { ButtonLink } from "@/components/ui/button";
import { site } from "@/config/site";

export const metadata: Metadata = {
  title: `About ${site.educator.name}`,
  description: `${site.educator.name}, founder and lead educator of SMA by Shenal (Smart Maths Academy).`,
};

const approach = [
  {
    icon: Lightbulb,
    title: "Concepts first",
    body: "Each topic starts with why a method works, so students can handle questions they have not seen before.",
  },
  {
    icon: Footprints,
    title: "Step by step",
    body: "Lessons move from the basics to harder problems in small steps, in the order of the school syllabus.",
  },
  {
    icon: BookOpenCheck,
    title: "Practice that counts",
    body: "Topic-wise practice and past paper questions follow every lesson, with worked answers to learn from.",
  },
  {
    icon: Target,
    title: "Ready for exams",
    body: "Revision and full-length papers before term tests and national exams build speed and confidence.",
  },
];

export default function AboutPage() {
  return (
    <>
      <section className="border-b border-ink-100 bg-brand-50/60">
        <Container className="grid items-center gap-10 py-12 sm:py-16 md:grid-cols-[1fr_22rem] lg:grid-cols-[1fr_26rem]">
          <div className="flex flex-col items-start gap-4">
            <p className="text-sm font-semibold tracking-wide text-brand-700 uppercase">About the academy</p>
            <h1 className="text-3xl leading-tight sm:text-4xl">
              {site.educator.name}
              <span className="mt-2 block text-xl font-semibold text-ink-600 sm:text-2xl">{site.educator.role}</span>
            </h1>
            <p className="max-w-xl text-lg leading-relaxed text-ink-600">
              {site.name} ({site.legalName}) is a maths academy for school students, founded and led by{" "}
              {site.educator.name}. Lessons, practice and live classes are planned around one goal: helping students
              understand mathematics well enough to use it with confidence.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <ButtonLink href="/courses">View courses</ButtonLink>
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
          <SectionHeading id="approach-heading" title="How we teach" />
          <ul className="grid gap-5 sm:grid-cols-2">
            {approach.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex gap-4 rounded-[var(--radius-card)] border border-ink-200 bg-white p-6">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                  <Icon className="size-6" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="font-bold text-ink-900">{title}</h3>
                  <p className="mt-1 leading-relaxed text-ink-600">{body}</p>
                </div>
              </li>
            ))}
          </ul>
        </Container>
      </section>
    </>
  );
}
