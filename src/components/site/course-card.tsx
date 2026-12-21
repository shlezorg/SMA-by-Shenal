import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { Medium } from "@/generated/prisma/enums";
import { Badge } from "@/components/ui/badge";
import { MEDIUM_LABEL } from "@/modules/public/catalogue";
import { getT } from "@/i18n/server";

export async function CourseCard({
  course,
}: {
  course: { slug: string; title: string; summary: string | null; medium: Medium; isFree: boolean; grade: { name: string } };
}) {
  const { t } = await getT();
  return (
    <Link
      href={`/courses/${course.slug}`}
      className="group flex h-full flex-col gap-3 rounded-[var(--radius-card)] border border-ink-200 bg-white p-5 shadow-[var(--shadow-card)] transition-colors hover:border-brand-300"
    >
      <div className="flex flex-wrap gap-2">
        <Badge>{t(course.grade.name)}</Badge>
        <Badge tone="neutral">{t(MEDIUM_LABEL[course.medium])}</Badge>
        {course.isFree && <Badge tone="success">{t("Free")}</Badge>}
      </div>
      <h3 className="text-lg leading-snug font-bold text-ink-900 group-hover:text-brand-700">{course.title}</h3>
      {course.summary && <p className="line-clamp-3 text-sm leading-relaxed text-ink-600">{course.summary}</p>}
      <span className="mt-auto flex items-center gap-1.5 pt-2 text-sm font-semibold text-brand-700">
        {t("See the course")}
        <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
      </span>
    </Link>
  );
}
