import type { ReactNode } from "react";
import { Container } from "@/components/layout/container";
import { Alert } from "@/components/ui/alert";
import { POLICY_VERSION } from "@/config/legal";

/** Long-form legal text with readable measure and heading rhythm. */
export function LegalDocument({
  title,
  updated,
  draft = false,
  children,
}: {
  title: string;
  /** "Last updated" line as the academy wrote it, e.g. "December 2026". */
  updated?: string;
  draft?: boolean;
  children: ReactNode;
}) {
  return (
    <Container className="py-10 sm:py-14">
      <article className="mx-auto flex max-w-3xl flex-col gap-6">
        <header className="flex flex-col gap-2">
          <h1 className="text-3xl sm:text-4xl">{title}</h1>
          <p className="text-sm text-ink-500">
            {updated ? `Last updated: ${updated}` : null}
            {updated ? " · " : null}Version {POLICY_VERSION}
          </p>
        </header>
        {draft && (
          <Alert tone="warning" title="Draft">
            This text is a working draft prepared with the platform. It has not yet been reviewed by a lawyer, and the
            academy will update it before payments open.
          </Alert>
        )}
        <div className="flex flex-col gap-4 leading-relaxed text-ink-700 [&_h2]:mt-6 [&_h3]:mt-2 [&_h3]:font-bold [&_h3]:text-ink-900 [&_h2]:text-xl [&_h2]:text-ink-900 [&_li]:ml-5 [&_li]:list-disc [&_li]:pl-1 [&_ul]:flex [&_ul]:flex-col [&_ul]:gap-1.5">
          {children}
        </div>
      </article>
    </Container>
  );
}
