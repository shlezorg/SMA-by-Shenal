import type { Metadata } from "next";
import Link from "next/link";
import { Wallet } from "lucide-react";
import { RolePortal } from "@/components/layout/role-portal";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { ADMIN_PORTAL_ROLES } from "@/modules/admin/roles";
import { payhereSetup } from "@/modules/billing/config";
import { listPaymentsForAdmin } from "@/modules/billing/payments";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "Payments" };

const dateFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Colombo" });
const TONE = { SUCCEEDED: "success", PENDING: "warning", FAILED: "danger", CANCELLED: "neutral", CHARGEDBACK: "danger" } as const;

export default function AdminPaymentsPage() {
  return (
    <RolePortal roles={ADMIN_PORTAL_ROLES} navRole="ACADEMY_ADMIN" path="/admin/payments" title="Payments">
      {async (viewer) => {
        const { payments, badEvents } = await listPaymentsForAdmin(db, viewer);
        const setup = payhereSetup();
        return (
          <div className="flex flex-col gap-6">
            {setup ? (
              <Alert tone={setup.cfg.sandbox ? "warning" : "success"} title={setup.cfg.sandbox ? "PayHere is in sandbox mode: payments here are tests and no real money moves." : "PayHere is live."}>
                {setup.cfg.sandbox && "Set PAYHERE_SANDBOX to false in Vercel when the merchant account is approved."}
              </Alert>
            ) : (
              <Alert tone="info" title="Online payment is switched off">
                Students ask to join paid courses and you approve them under Course requests. Add the PayHere settings to switch on online payment (docs/payments-and-live-classes.md).
              </Alert>
            )}
            {badEvents.length > 0 && (
              <Alert tone="warning" title="PayHere messages that were not applied">
                <ul className="list-disc pl-5">
                  {badEvents.map((e) => (
                    <li key={e.id}>
                      {dateFmt.format(e.receivedAt)}: {e.signatureValid ? (e.error ?? "") : "signature did not verify"}
                      {e.payment && ` (${e.payment.orderId})`}
                    </li>
                  ))}
                </ul>
              </Alert>
            )}
            {payments.length === 0 ? (
              <EmptyState icon={Wallet} title="No payments yet" description="Online payments appear here with their PayHere status." />
            ) : (
              <Table>
                <caption className="sr-only">Online payments, newest first</caption>
                <THead>
                  <TR>
                    <TH>When</TH>
                    <TH>Student</TH>
                    <TH>Course and fee</TH>
                    <TH>Amount</TH>
                    <TH>Status</TH>
                    <TH>Reference</TH>
                  </TR>
                </THead>
                <TBody>
                  {payments.map((p) => (
                    <TR key={p.id}>
                      <TD>{dateFmt.format(p.paidAt ?? p.createdAt)}</TD>
                      <TD>
                        <Link href={`/admin/users/${p.student.id}`} className="font-semibold text-ink-900 hover:text-brand-700">{p.student.name}</Link>
                      </TD>
                      <TD>
                        <p>{p.course?.title ?? "—"}</p>
                        <p className="text-ink-500">{p.plan?.name}</p>
                      </TD>
                      <TD>{formatMoney(p.amountMinor, p.currency)}</TD>
                      <TD><Badge tone={TONE[p.status as keyof typeof TONE] ?? "neutral"}>{p.status.toLowerCase().replace("_", " ")}</Badge></TD>
                      <TD>
                        <p className="font-mono text-xs">{p.orderId}</p>
                        {p.gatewayPaymentId && <p className="font-mono text-xs text-ink-500">PayHere {p.gatewayPaymentId}</p>}
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            )}
          </div>
        );
      }}
    </RolePortal>
  );
}
