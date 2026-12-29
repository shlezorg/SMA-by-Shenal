import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * A single figure on a dashboard. `value` must come from the database; when
 * there is nothing to count yet, pass `null` and the tile says so instead of
 * showing a made-up number.
 */
export function Stat({
  label,
  value,
  hint,
  emptyLabel = "No data yet",
  icon: Icon,
  className,
}: {
  label: string;
  value: ReactNode | null;
  hint?: ReactNode;
  /** Shown when value is null; pass a translated string in localised portals. */
  emptyLabel?: string;
  icon?: LucideIcon;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-2 rounded-[var(--radius-card)] border border-ink-200 bg-white p-5", className)}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-ink-500">{label}</p>
        {Icon && <Icon className="size-5 text-brand-600" aria-hidden="true" />}
      </div>
      {value === null ? (
        <p className="text-sm text-ink-500">{emptyLabel}</p>
      ) : (
        <p className="text-3xl font-bold tracking-tight text-ink-900 tabular-nums">{value}</p>
      )}
      {hint && <p className="text-xs text-ink-500">{hint}</p>}
    </div>
  );
}
