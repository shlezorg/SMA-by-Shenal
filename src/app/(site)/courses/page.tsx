import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BookOpen } from "lucide-react";
import { Container } from "@/components/layout/container";
import { CourseCard } from "@/components/site/course-card";
import { PageIntro } from "@/components/site/page-intro";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import type { Medium } from "@/generated/prisma/enums";
import { cn } from "@/lib/cn";
import { db } from "@/lib/db";
import { listActiveGrades, listPublishedCourses, parseGradeLevel, parseMedium } from "@/modules/public/catalogue";

export const metadata: Metadata = {
  title: "Courses",
  description: "Maths courses by grade and medium at SMA by Shenal.",
};

export default function CoursesPage({ searchParams }: PageProps<"/courses">) {
  return (
    <>
      <PageIntro eyebrow="Courses" title="Maths courses by grade">
        Every course follows the school syllabus for its grade, one topic at a time.
      </PageIntro>
      <Container className="py-10 sm:py-14">
        <Suspense fallback={<div className="h-64 animate-pulse rounded-[var(--radius-card)] bg-ink-100" aria-hidden="true" />}>
          <CourseList searchParams={searchParams} />
        </Suspense>
      </Container>
    </>
  );
}

function href(grade?: number, medium?: Medium) {
  const p = new URLSearchParams();
  if (grade !== undefined) p.set("grade", String(grade));
  if (medium) p.set("medium", medium.toLowerCase());
  const q = p.toString();
  return q ? `/courses?${q}` : "/courses";
}

function FilterChip({ to, active, children }: { to: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={to}
      aria-current={active ? "true" : undefined}
      className={cn(
        "rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
        active ? "border-brand-600 bg-brand-600 text-white" : "border-ink-200 bg-white text-ink-700 hover:border-brand-300",
      )}
    >
      {children}
    </Link>
  );
}

async function CourseList({ searchParams }: { searchParams: PageProps<"/courses">["searchParams"] }) {
  const sp = await searchParams;
  const grade = parseGradeLevel(sp.grade);
  const medium = parseMedium(sp.medium);
  const [grades, courses] = await Promise.all([listActiveGrades(db), listPublishedCourses(db, { gradeLevel: grade, medium })]);

  return (
    <div className="flex flex-col gap-8">
      {grades.length > 0 && (
        <div className="flex flex-col gap-3">
          <nav aria-label="Filter by grade" className="flex flex-wrap gap-2">
            <FilterChip to={href(undefined, medium)} active={grade === undefined}>
              All grades
            </FilterChip>
            {grades.map((g) => (
              <FilterChip key={g.id} to={href(g.level, medium)} active={grade === g.level}>
                {g.name}
              </FilterChip>
            ))}
          </nav>
          <nav aria-label="Filter by medium" className="flex flex-wrap gap-2">
            <FilterChip to={href(grade, undefined)} active={!medium}>
              Both mediums
            </FilterChip>
            <FilterChip to={href(grade, "SINHALA")} active={medium === "SINHALA"}>
              Sinhala medium
            </FilterChip>
            <FilterChip to={href(grade, "ENGLISH")} active={medium === "ENGLISH"}>
              English medium
            </FilterChip>
          </nav>
        </div>
      )}

      {courses.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title={grade !== undefined || medium ? "No courses match this choice yet" : "Courses are being prepared"}
          description="Published courses appear here as soon as the academy opens them. Contact us to ask about the next intake."
          action={
            <ButtonLink href="/contact" variant="secondary" size="sm">
              Contact the academy
            </ButtonLink>
          }
        />
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((c) => (
            <li key={c.id}>
              <CourseCard course={c} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
