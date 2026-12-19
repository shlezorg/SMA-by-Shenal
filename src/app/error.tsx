"use client";

import { TriangleAlert } from "lucide-react";
import { Container } from "@/components/layout/container";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

/**
 * Shown when a page fails on the server, so a visitor sees a message and a way
 * out instead of a page that never finishes loading. Details stay in the logs.
 */
export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <Container className="py-16">
      <EmptyState
        icon={TriangleAlert}
        title="This page could not load"
        description={
          <>
            Something went wrong on our side. Please try again, or contact the academy if it keeps happening.
            {error.digest && <span className="mt-2 block text-xs text-ink-500">Reference: {error.digest}</span>}
          </>
        }
        action={
          <div className="flex flex-wrap justify-center gap-3">
            <Button onClick={() => retry()}>Try again</Button>
            <ButtonLink href="/" variant="secondary">
              Go to the home page
            </ButtonLink>
          </div>
        }
      />
    </Container>
  );
}
