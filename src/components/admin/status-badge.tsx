import { Badge } from "@/components/ui/badge";
import { getT } from "@/i18n/server";

const PUBLISH = {
  PUBLISHED: { tone: "success", label: "Published" },
  DRAFT: { tone: "neutral", label: "Draft" },
  ARCHIVED: { tone: "warning", label: "Archived" },
} as const;

const USER = {
  ACTIVE: { tone: "success", label: "Active" },
  PENDING: { tone: "warning", label: "Awaiting approval" },
  SUSPENDED: { tone: "danger", label: "Suspended" },
  DEACTIVATED: { tone: "neutral", label: "Closed" },
} as const;

const ENROLMENT = {
  ACTIVE: { tone: "success", label: "Active" },
  PENDING: { tone: "warning", label: "Requested" },
  SUSPENDED: { tone: "danger", label: "Paused" },
  EXPIRED: { tone: "neutral", label: "Ended" },
  CANCELLED: { tone: "neutral", label: "Cancelled" },
} as const;

export async function PublishBadge({ status }: { status: keyof typeof PUBLISH }) {
  const { t } = await getT();
  return <Badge tone={PUBLISH[status].tone}>{t(PUBLISH[status].label)}</Badge>;
}
export async function UserStatusBadge({ status }: { status: keyof typeof USER }) {
  const { t } = await getT();
  return <Badge tone={USER[status].tone}>{t(USER[status].label)}</Badge>;
}
export async function EnrolmentBadge({ status }: { status: keyof typeof ENROLMENT }) {
  const { t } = await getT();
  return <Badge tone={ENROLMENT[status].tone}>{t(ENROLMENT[status].label)}</Badge>;
}
