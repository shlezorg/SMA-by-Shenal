import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import {
  ArrowRight,
  BarChart3,
  BookOpenCheck,
  ClipboardList,
  GraduationCap,
  Laptop,
  Layers,
  PlayCircle,
  Target,
  UserRoundCheck,
  UsersRound,
} from "lucide-react";
import { Container } from "@/components/layout/container";
import { SectionHeading } from "@/components/site/page-intro";
import { ButtonLink } from "@/components/ui/button";
import { MathText } from "@/components/ui/math";
import { site } from "@/config/site";
import { db } from "@/lib/db";
import { listActiveGrades } from "@/modules/public/catalogue";
import { getT } from "@/i18n/server";

/** Rendered per request: the language comes from the visitor's cookie. */
export const instant = false;

export const metadata: Metadata = {
  title: { absolute: "SMA by Shenal | Smart Maths Academy" },
  description:
    "Online maths classes for Grade 6 to Grade 11 with Kavishka Shenal, founder of Smart Maths Academy (SMA by Shenal).",
};

const promises = [
  { icon: GraduationCap, label: "School curriculum aligned" },
  { icon: BarChart3, label: "Concept to exam mastery" },
  { icon: Laptop, label: "Online and on demand" },
  { icon: UsersRound, label: "Guided by {name}" },
];

const highlights = [
  {
    icon: PlayCircle,
    title: "Video lessons",
    body: "Clear explanations that build from the basics to advanced topics.",
  },
  {
    icon: ClipboardList,
    title: "Practice and revision",
    body: "Topic-wise practice, important past paper questions and model papers.",
  },
  {
    icon: Target,
    title: "Exam preparation",
    body: "Exam technique, important questions and full-length papers.",
  },
  {
    icon: BarChart3,
    title: "Progress tracking",
    body: "See what you have finished, find weak areas and keep improving.",
  },
];

const steps = [
  {
    icon: UserRoundCheck,
    title: "Create a student account",
    body: "Register with the student's grade and medium, and a parent or guardian's contact details and consent.",
  },
  {
    icon: BookOpenCheck,
    title: "The academy confirms it",
    body: "Every new registration is checked by the academy before the account opens. You will see the status when you log in.",
  },
  {
    icon: Layers,
    title: "Choose a course and start",
    body: "Pick your grade's course, follow the lessons in order and join the live classes on the timetable.",
  },
];

/** Decorative formulas from the design, hidden from assistive technology. */
const formulas = [
  { tex: "a^2 + b^2 = c^2", className: "left-[41%] top-[7%] text-2xl" },
  { tex: "y = x^2", className: "left-[47%] bottom-[12%] text-xl" },
  { tex: "\\sum_{n=1}^{\\infty} \\frac{1}{n^2}", className: "right-[3%] top-[5%] text-lg" },
  { tex: "\\pi", className: "right-[1.5%] bottom-[30%] text-5xl" },
];

export default async function HomePage() {
  const { t } = await getT();
  return (
    <>
      <section className="relative overflow-hidden bg-gradient-to-b from-brand-50 to-white">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 hidden text-brand-700/35 lg:block">
          {formulas.map((f) => (
            <MathText key={f.tex} tex={f.tex} className={`absolute ${f.className}`} />
          ))}
        </div>
        <Container className="relative grid items-center gap-12 py-14 sm:py-20 lg:grid-cols-[1.1fr_0.9fr] lg:py-24">
          <div className="flex flex-col items-start gap-6">
            <span className="rounded-full bg-brand-100 px-3.5 py-1 text-sm font-semibold text-brand-800">
              {site.legalName}
            </span>
            <h1 className="text-4xl leading-[1.08] sm:text-5xl lg:text-[3.5rem]">
              {t("Master mathematics with")}{" "}
              <span className="text-brand-600 underline decoration-brand-300 decoration-4 underline-offset-8">
                {t("confidence")}
              </span>
            </h1>
            <p className="max-w-xl text-lg leading-relaxed text-ink-600">
              {t("Step-by-step, concept-focused maths learning for school students. Build a strong foundation, improve problem-solving and reach your academic goals with guidance from")}{" "}
              <strong className="text-ink-900">{site.educator.name}</strong>.
            </p>
            <div className="flex flex-wrap gap-3">
              <ButtonLink href="/register" size="lg">
                <PlayCircle aria-hidden="true" />
                {t("Start learning")}
                <ArrowRight aria-hidden="true" />
              </ButtonLink>
              <ButtonLink href="/courses" size="lg" variant="secondary">
                <Layers aria-hidden="true" />
                {t("View courses")}
              </ButtonLink>
            </div>
            <ul className="mt-2 grid w-full grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
              {promises.map(({ icon: Icon, label }) => (
                <li key={label} className="flex items-center gap-2.5 text-sm font-medium text-ink-700">
                  <Icon className="size-6 shrink-0 text-brand-600" aria-hidden="true" />
                  {t(label, { name: site.educator.name })}
                </li>
              ))}
            </ul>
          </div>

          <figure className="relative mx-auto w-full max-w-md lg:max-w-none">
            <div className="overflow-hidden rounded-[1.75rem] bg-ink-100 shadow-[var(--shadow-raised)]">
              <Image
                src={site.educator.photo.src}
                alt={site.educator.photo.alt}
                width={site.educator.photo.width}
                height={site.educator.photo.height}
                priority
                sizes="(min-width: 1024px) 40vw, (min-width: 640px) 28rem, 90vw"
                className="h-auto w-full"
              />
            </div>
            <figcaption className="absolute -bottom-5 left-4 rounded-2xl border border-ink-100 bg-white px-5 py-3.5 shadow-[var(--shadow-raised)] sm:left-6">
              <p className="border-l-4 border-brand-600 pl-3 text-xl font-extrabold text-ink-900">{site.educator.fullName}</p>
              <p className="pl-4 text-sm font-medium text-ink-700">{site.educator.role}</p>
              <p className="pl-4 text-xs text-ink-500">{site.educator.organisation}</p>
            </figcaption>
          </figure>
        </Container>
      </section>

      <section aria-labelledby="grades-heading" className="border-b border-ink-100 py-14">
        <Container className="flex flex-col gap-6">
          <SectionHeading id="grades-heading" title={t("Choose your grade")}>
            {t("Start with your grade and follow structured, easy-to-follow lessons.")}
          </SectionHeading>
          <Suspense fallback={<GradeSkeleton />}>
            <GradeLinks />
          </Suspense>
        </Container>
      </section>

      <section aria-labelledby="highlights-heading" className="py-14 sm:py-16">
        <Container className="flex flex-col gap-8">
          <SectionHeading id="highlights-heading" title={t("How the courses are built")}>
            {t("Structured maths courses designed for real understanding and better results.")}
          </SectionHeading>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {highlights.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex gap-4 rounded-[var(--radius-card)] border border-ink-200 bg-white p-5 shadow-[var(--shadow-card)]">
                <Icon className="mt-0.5 size-8 shrink-0 text-brand-600" aria-hidden="true" strokeWidth={1.75} />
                <div>
                  <h3 className="font-bold text-ink-900">{t(title)}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-ink-600">{t(body)}</p>
                </div>
              </li>
            ))}
          </ul>
        </Container>
      </section>

      <section aria-labelledby="steps-heading" className="bg-brand-800 py-14 text-white sm:py-16">
        <Container className="flex flex-col gap-8">
          <h2 id="steps-heading" className="text-2xl text-white sm:text-[1.75rem]">
            {t("How joining works")}
          </h2>
          <ol className="grid gap-6 md:grid-cols-3">
            {steps.map(({ icon: Icon, title, body }, i) => (
              <li key={title} className="flex flex-col gap-3 rounded-[var(--radius-card)] bg-white/8 p-6 ring-1 ring-white/15">
                <div className="flex items-center gap-3">
                  <span className="flex size-9 items-center justify-center rounded-full bg-white text-sm font-extrabold text-brand-800">
                    {i + 1}
                  </span>
                  <Icon className="size-6 text-brand-200" aria-hidden="true" />
                </div>
                <h3 className="text-lg font-bold text-white">{t(title)}</h3>
                <p className="text-sm leading-relaxed text-brand-100">{t(body)}</p>
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-3">
            <ButtonLink href="/register" className="bg-white text-brand-800 hover:bg-brand-50">
              {t("Create an account")}
            </ButtonLink>
            <ButtonLink href="/contact" variant="ghost" className="text-white ring-1 ring-white/40 hover:bg-white/10 hover:text-white">
              {t("Ask a question first")}
            </ButtonLink>
          </div>
        </Container>
      </section>

      <section aria-labelledby="educator-heading" className="py-14 sm:py-16">
        <Container className="grid items-center gap-8 md:grid-cols-[12rem_1fr]">
          <Image
            src={site.educator.photo.src}
            alt=""
            width={192}
            height={192}
            className="size-40 rounded-full object-cover ring-4 ring-brand-100 md:size-48"
          />
          <div className="flex flex-col items-start gap-3">
            <p className="text-sm font-semibold tracking-wide text-brand-700 uppercase">{t("Your teacher")}</p>
            <h2 id="educator-heading" className="text-2xl sm:text-[1.75rem]">
              {t("Meet {name}", { name: site.educator.fullName })}
            </h2>
            <p className="max-w-2xl text-ink-600">
              {site.educator.fullName} {t("is the founder of Smart Maths Academy. Through SMA, he aims to make mathematics easier to understand through structured lessons, practical learning and examination-focused teaching.")}
            </p>
            <ButtonLink href="/about" variant="subtle">
              {t("About {name}", { name: site.educator.name })}
              <ArrowRight aria-hidden="true" />
            </ButtonLink>
          </div>
        </Container>
      </section>
    </>
  );
}

async function GradeLinks() {
  const { t } = await getT();
  const grades = await listActiveGrades(db);
  if (grades.length === 0) {
    return (
      <p className="rounded-[var(--radius-card)] border border-dashed border-ink-300 bg-ink-50/60 px-5 py-6 text-ink-600">
        {t("Grades for the new term are being set up.")}{" "}
        <Link href="/contact" className="font-semibold text-brand-700 underline underline-offset-4">
          {t("Contact the academy")}
        </Link>{" "}
        {t("to ask about classes.")}
      </p>
    );
  }
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-3">
      {grades.map((g) => (
        <li key={g.id}>
          <Link
            href={`/courses?grade=${g.level}`}
            className="group flex h-full flex-col gap-2 rounded-[var(--radius-card)] border border-brand-100 bg-brand-50 p-4 transition-colors hover:border-brand-300 hover:bg-brand-100"
          >
            <GraduationCap className="size-6 text-brand-600" aria-hidden="true" />
            <span className="flex items-center justify-between text-lg font-bold text-ink-900">
              {t(g.name)}
              <ArrowRight className="size-5 text-brand-600 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </span>
            <span className="text-xs text-ink-600">
              {g.courseCount === 0 ? t("Courses coming soon") : g.courseCount === 1 ? t("1 course") : t("{n} courses", { n: g.courseCount })}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function GradeSkeleton() {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-3" aria-hidden="true">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="h-28 animate-pulse rounded-[var(--radius-card)] bg-ink-100" />
      ))}
    </div>
  );
}
