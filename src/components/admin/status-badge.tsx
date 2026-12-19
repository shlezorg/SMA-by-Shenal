import { Badge } from "@/components/ui/badge";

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

export function PublishBadge({ status }: { status: keyof typeof PUBLISH }) {
  return <Badge tone={PUBLISH[status].tone}>{PUBLISH[status].label}</Badge>;
}
export function UserStatusBadge({ status }: { status: keyof typeof USER }) {
  return <Badge tone={USER[status].tone}>{USER[status].label}</Badge>;
}
export function EnrolmentBadge({ status }: { status: keyof typeof ENROLMENT }) {
  return <Badge tone={ENROLMENT[status].tone}>{ENROLMENT[status].label}</Badge>;
}
