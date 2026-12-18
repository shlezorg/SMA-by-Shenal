import { CheckCircle2, Circle, CircleDot, Lock } from "lucide-react";
import type { ProgressStatus } from "@/generated/prisma/enums";

export function LessonStatusIcon({ status, locked }: { status: ProgressStatus; locked?: boolean }) {
  if (locked) return <Lock className="size-4 shrink-0 text-ink-400" aria-label="Locked" />;
  if (status === "COMPLETED") return <CheckCircle2 className="size-4 shrink-0 text-success-700" aria-label="Completed" />;
  if (status === "IN_PROGRESS") return <CircleDot className="size-4 shrink-0 text-brand-600" aria-label="In progress" />;
  return <Circle className="size-4 shrink-0 text-ink-300" aria-label="Not started" />;
}
