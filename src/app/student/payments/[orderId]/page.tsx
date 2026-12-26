import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PayHereForm } from "@/components/billing/payhere-form";
import { RolePortal } from "@/components/layout/role-portal";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { payhereSetup } from "@/modules/billing/config";
import { getCheckout, getMyPayment, PaymentError } from "@/modules/billing/payments";
import { checkoutUrl } from "@/modules/billing/payhere";
import { getT } from "@/i18n/server";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Payment") };
}

const dateFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Colombo" });

export default async function PaymentPage({ params, searchParams }: PageProps<"/student/payments/[orderId]">) {
  const { orderId } = await params;
  if (!/^SMA-[0-9A-Z-]{6,40}$/.test(orderId)) notFound();
  const sp = await searchParams;
  return (
    <RolePortal roles={["STUDENT"]} navRole="STUDENT" path={`/student/payments/${orderId}`} navPath="/student/payments" title="Payment">
      {async (user) => {
        const { t } = await getT();
        let payment;
        try {
          payment = await getMyPayment(db, user, orderId);
        } catch (e) {
          if (e instanceof PaymentError) notFound();
          throw e;
        }
        const setup = payhereSetup();

        // Going to PayHere: only for an unpaid payment of this student.
        if (sp.pay === "1" && payment.status === "PENDING" && setup) {
          const co = await getCheckout(db, user, orderId, setup.cfg, setup);
          return (
            <div className="flex max-w-xl flex-col gap-4">
              <h2 className="text-2xl">{t("Taking you to PayHere…")}</h2>
              <p className="text-ink-700">
                {co.course?.title} · {formatMoney(co.amountMinor, co.currency)}
              </p>
              <PayHereForm action={checkoutUrl(setup.cfg)} fields={co.form} label={t("Continue to PayHere")} />
              <p className="text-sm text-ink-600">{t("You pay on PayHere’s secure page. The academy never sees your card details.")}</p>
            </div>
          );
        }

        return (
          <div className="flex max-w-xl flex-col gap-4">
            <h2 className="text-2xl">{payment.course?.title ?? t("Payment")}</h2>
            <p className="text-ink-700">
              {payment.plan?.name} · {formatMoney(payment.amountMinor, payment.currency)} · {t("Reference")} {payment.orderId}
            </p>
            {payment.status === "SUCCEEDED" ? (
              <Alert tone="success" title={t("Payment received")}>
                {payment.paidAt && dateFmt.format(payment.paidAt)}
              </Alert>
            ) : payment.status === "PENDING" ? (
              <Alert tone="info" title={t("Waiting for PayHere to confirm")}>
                {t("If you paid, this usually takes under a minute. Refresh this page to check. If you did not finish paying, nothing was charged.")}
              </Alert>
            ) : (
              <Alert tone="warning" title={t("This payment was not completed")}>
                {t("Nothing was charged. You can try again from the course page.")}
              </Alert>
            )}
            <div className="flex flex-wrap gap-3">
              {payment.status === "PENDING" && setup && (
                <ButtonLink href={`/student/payments/${orderId}?pay=1`} variant="secondary" size="sm">
                  {t("Go back to PayHere")}
                </ButtonLink>
              )}
              {payment.course && (
                <ButtonLink href={`/student/courses/${payment.course.slug}`} size="sm">
                  {t("Open the course")}
                </ButtonLink>
              )}
              <Link href="/student/payments" className="self-center text-sm font-semibold text-brand-700 hover:underline">
                {t("All my payments")}
              </Link>
            </div>
            <Badge tone="neutral" className="self-start">{t(payment.status === "SUCCEEDED" ? "Paid" : payment.status === "PENDING" ? "Pending" : "Not completed")}</Badge>
          </div>
        );
      }}
    </RolePortal>
  );
}
