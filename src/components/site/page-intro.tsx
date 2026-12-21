import type { ReactNode } from "react";
import { Container } from "@/components/layout/container";
import { getT } from "@/i18n/server";

/** Heading band at the top of each public inner page. */
export async function PageIntro({ eyebrow, title, children }: { eyebrow?: string; title: ReactNode; children?: ReactNode }) {
  const { t } = await getT();
  return (
    <section className="border-b border-ink-100 bg-brand-50/60">
      <Container className="flex flex-col gap-3 py-12 sm:py-16">
        {eyebrow && <p className="text-sm font-semibold tracking-wide text-brand-700 uppercase">{t(eyebrow)}</p>}
        <h1 className="max-w-3xl text-3xl leading-tight sm:text-4xl">{title}</h1>
        {children && <div className="max-w-2xl text-lg leading-relaxed text-ink-600">{children}</div>}
      </Container>
    </section>
  );
}

/** Section heading with the short brand bar used in the design. */
export function SectionHeading({ id, title, children }: { id?: string; title: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <h2 id={id} className="border-l-4 border-brand-600 pl-3 text-2xl leading-tight sm:text-[1.75rem]">
        {title}
      </h2>
      {children && <p className="max-w-xl pl-4 text-ink-600">{children}</p>}
    </div>
  );
}
