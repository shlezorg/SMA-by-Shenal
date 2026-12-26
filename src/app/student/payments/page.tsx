import type { Metadata } from "next";
import Link from "next/link";
import { Wallet } from "lucide-react";
import { RolePortal } from "@/components/layout/role-portal";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { listMyPayments } from "@/modules/billing/payments";
import { getT } from "@/i18n/server";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("My payments") };
}

const dateFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "Asia/Colombo" });
const TONE = { SUCCEEDED: "success", PENDING: "warning" } as const;
const LABEL: Record<string, string> = { SUCCEEDED: "Paid", PENDING: "Pending", FAILED: "Not completed", CANCELLED: "Not completed", REFUNDED: "Refunded", PARTIALLY_REFUNDED: "Partly refunded", CHARGEDBACK: "Reversed" };

export default function MyPaymentsPage() {
  return (
    <RolePortal roles={["STUDENT"]} navRole="STUDENT" path="/student/payments" title="My payments">
      {async (user) => {
        const { t } = await getT();
        const payments = await listMyPayments(db, user);
        if (payments.length === 0) {
          return <EmptyState icon={Wallet} title={t("No payments yet")} description={t("When you pay a course fee online, it is listed here.")} />;
        }
        return (
          <ul className="flex max-w-2xl flex-col gap-3">
            {payments.map((p) => (
              <li key={p.orderId}>
                <Link href={`/student/payments/${p.orderId}`} className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-card)] border border-ink-200 bg-white p-4 hover:border-brand-300">
                  <div>
                    <p className="font-bold text-ink-900">{p.course?.title ?? t("Payment")}</p>
                    <p className="text-sm text-ink-600">
                      {p.plan?.name} · {formatMoney(p.amountMinor, p.currency)} · {dateFmt.format(p.paidAt ?? p.createdAt)}
                    </p>
                  </div>
                  <Badge tone={TONE[p.status as keyof typeof TONE] ?? "neutral"}>{t(LABEL[p.status] ?? "Pending")}</Badge>
                </Link>
              </li>
            ))}
          </ul>
        );
      }}
    </RolePortal>
  );
}
