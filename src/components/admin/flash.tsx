import { Alert } from "@/components/ui/alert";

const OK: Record<string, string> = {
  saved: "Saved.",
  created: "Course created as a draft. Add details, assign a teacher, then publish it when lessons are ready.",
  published: "Published. Students can now see it.",
  draft: "Moved back to draft. Students can no longer see it.",
  archived: "Archived. Students can no longer see it.",
  deleted: "Deleted.",
  "grade-added": "Grade added.",
  "teacher-assigned": "Teacher assigned.",
  "teacher-removed": "Teacher removed from this course.",
  "plan-added": "Fee plan added.",
  invited: "Account created. A link to choose a password has been emailed. It works for one hour.",
  "invite-failed": "Account created, but the password email could not be sent. Check that email (Resend) is set up, then use “Email a password link”.",
  "link-sent": "A link to choose a password has been emailed. It works for one hour.",
  active: "The account is active.",
  suspended: "The account is suspended and signed out everywhere.",
  deactivated: "The account is closed and signed out everywhere.",
  "signed-out": "Signed out on every device.",
  "role-granted": "Role added.",
  "role-removed": "Role removed.",
  enrolled: "Enrolled. The student has been notified.",
  "enrolment-active": "Access restored. The student has been notified.",
  "enrolment-suspended": "Access paused. The student has been notified.",
  "enrolment-cancelled": "Enrolment cancelled. The student has been notified.",
  "link-approved": "Link approved. The parent can now see the student's courses and progress, and has been notified.",
  "link-rejected": "Request rejected. The parent has been notified.",
  "link-revoked": "Link ended. The parent can no longer see the student's records.",
};

/** Shows the result of the last form on the page (?ok= or ?error=). */
export function Flash({ ok, error }: { ok?: string | string[]; error?: string | string[] }) {
  if (typeof error === "string" && error) return <Alert tone="danger" title={error.slice(0, 200)} />;
  if (typeof ok === "string" && OK[ok]) return <Alert tone={ok === "invite-failed" ? "warning" : "success"} title={OK[ok]} />;
  return null;
}
