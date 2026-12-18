import type { Metadata } from "next";
import Link from "next/link";
import { Inbox } from "lucide-react";
import { RolePortal } from "@/components/layout/role-portal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import type { EnquiryStatus } from "@/generated/prisma/enums";
import { cn } from "@/lib/cn";
import { db } from "@/lib/db";
import { ENQUIRY_TOPICS, listEnquiries } from "@/modules/public/enquiries";
import { setEnquiryStatusAction } from "./actions";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

export const metadata: Metadata = { title: "Contact messages" };

const dateFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Colombo" });
const TABS: { status: EnquiryStatus; label: string }[] = [
  { status: "NEW", label: "New" },
  { status: "HANDLED", label: "Handled" },
  { status: "SPAM", label: "Spam" },
];
const topicLabel = Object.fromEntries(ENQUIRY_TOPICS.map((t) => [t.value, t.label]));

export default function EnquiriesPage({ searchParams }: PageProps<"/admin/enquiries">) {
  return (
    <RolePortal roles={["SUPER_ADMIN", "ACADEMY_ADMIN"]} navRole="ACADEMY_ADMIN" path="/admin/enquiries" title="Contact messages">
      {async (viewer) => {
        const sp = await searchParams;
        const status = TABS.find((t) => t.status === String(sp.status ?? "").toUpperCase())?.status ?? "NEW";
        const items = await listEnquiries(db, viewer, status);
        return (
          <div className="flex flex-col gap-6">
            <nav aria-label="Message status" className="flex gap-2">
              {TABS.map((t) => (
                <Link
                  key={t.status}
                  href={t.status === "NEW" ? "/admin/enquiries" : `/admin/enquiries?status=${t.status.toLowerCase()}`}
                  aria-current={t.status === status ? "page" : undefined}
                  className={cn(
                    "rounded-full border px-3.5 py-1.5 text-sm font-medium",
                    t.status === status ? "border-brand-600 bg-brand-600 text-white" : "border-ink-200 bg-white text-ink-700 hover:border-brand-300",
                  )}
                >
                  {t.label}
                </Link>
              ))}
            </nav>
            {items.length === 0 ? (
              <EmptyState
                icon={Inbox}
                title={status === "NEW" ? "No new messages" : `No ${status === "HANDLED" ? "handled" : "spam"} messages`}
                description="Messages sent through the website's contact form appear here."
              />
            ) : (
              <ul className="flex flex-col gap-4">
                {items.map((m) => (
                  <li key={m.id} className="rounded-[var(--radius-card)] border border-ink-200 bg-white p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-ink-900">{m.name}</p>
                        <p className="text-sm text-ink-600">
                          <a href={`mailto:${m.email}`} className="text-brand-700 hover:underline">
                            {m.email}
                          </a>
                          {m.phone && <span> · {m.phone}</span>}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <Badge tone="neutral">{topicLabel[m.topic]}</Badge>
                        <span className="text-xs text-ink-500">{dateFmt.format(m.createdAt)}</span>
                      </div>
                    </div>
                    <p className="mt-3 whitespace-pre-line text-ink-700">{m.message}</p>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-ink-100 pt-3">
                      <p className="text-xs text-ink-500">
                        {m.handledAt &&
                          `${m.status === "SPAM" ? "Marked spam" : "Handled"} ${dateFmt.format(m.handledAt)}${m.handledBy ? ` by ${m.handledBy.name}` : ""}`}
                      </p>
                      <form action={setEnquiryStatusAction} className="flex gap-2">
                        <input type="hidden" name="id" value={m.id} />
                        {m.status !== "HANDLED" && (
                          <Button type="submit" name="status" value="HANDLED" size="sm">
                            Mark handled
                          </Button>
                        )}
                        {m.status === "NEW" && (
                          <Button type="submit" name="status" value="SPAM" size="sm" variant="ghost">
                            Spam
                          </Button>
                        )}
                        {m.status !== "NEW" && (
                          <Button type="submit" name="status" value="NEW" size="sm" variant="secondary">
                            Reopen
                          </Button>
                        )}
                      </form>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      }}
    </RolePortal>
  );
}
