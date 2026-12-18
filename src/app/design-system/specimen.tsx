import type { ReactNode } from "react";

export function Section({ id, title, description, children }: { id: string; title: string; description?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24 border-t border-ink-200 py-12">
      <h2 id={`${id}-title`} className="text-2xl">
        {title}
      </h2>
      {description && <p className="mt-2 max-w-2xl text-ink-600">{description}</p>}
      <div className="mt-8">{children}</div>
    </section>
  );
}

/** Wraps a live component sample. `inert` makes its links unclickable, since most target pages are built in later stages. */
export function Specimen({ label, children, inert = false }: { label: string; children: ReactNode; inert?: boolean }) {
  return (
    <figure className="flex flex-col gap-3">
      <div className="overflow-hidden rounded-[var(--radius-card)] border border-ink-200 bg-white" inert={inert}>
        {children}
      </div>
      <figcaption className="text-sm text-ink-500">{label}</figcaption>
    </figure>
  );
}
