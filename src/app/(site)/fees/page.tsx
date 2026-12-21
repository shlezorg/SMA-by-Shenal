import type { Metadata } from "next";
import { Suspense } from "react";
import { Wallet } from "lucide-react";
import { Container } from "@/components/layout/container";
import { PageIntro } from "@/components/site/page-intro";
import { PlanCard } from "@/components/site/plan-card";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { db } from "@/lib/db";
import { listActivePlans } from "@/modules/public/catalogue";
import { getT } from "@/i18n/server";

/** Rendered per request: the language comes from the visitor's cookie. */
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return {
    title: t("Class fees"),
  description: "Current class fees at SMA by Shenal.",
  };
}

export default async function FeesPage() {
  const { t } = await getT();
  return (
    <>
      <PageIntro eyebrow="Fees" title={t("Class fees")}>
        {t("These are the fees the academy currently charges. Prices are shown in the currency you will pay in.")}
      </PageIntro>
      <Container className="py-10 sm:py-14">
        <Suspense fallback={<div className="h-64 animate-pulse rounded-[var(--radius-card)] bg-ink-100" aria-hidden="true" />}>
          <Plans />
        </Suspense>
      </Container>
    </>
  );
}

async function Plans() {
  const { t } = await getT();
  const plans = await listActivePlans(db);
  if (plans.length === 0) {
    return (
      <EmptyState
        icon={Wallet}
        title={t("Fees have not been published yet")}
        description={t("The academy will list its class fees here. Until then, contact us and we will tell you the current fee for your grade.")}
        action={
          <ButtonLink href="/contact?topic=FEES" variant="secondary" size="sm">
            {t("Ask about fees")}
          </ButtonLink>
        }
      />
    );
  }
  return (
    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {plans.map((p) => (
        <li key={p.id}>
          <PlanCard plan={p} />
        </li>
      ))}
    </ul>
  );
}
