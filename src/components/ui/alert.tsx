import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

const tones = {
  info: { box: "border-brand-200 bg-brand-50 text-brand-900", icon: Info, iconClass: "text-brand-700" },
  success: { box: "border-success-700/25 bg-success-50 text-ink-900", icon: CheckCircle2, iconClass: "text-success-700" },
  warning: { box: "border-warning-700/25 bg-warning-50 text-ink-900", icon: AlertTriangle, iconClass: "text-warning-700" },
  danger: { box: "border-danger-700/25 bg-danger-50 text-ink-900", icon: XCircle, iconClass: "text-danger-700" },
} as const;

export interface AlertProps extends Omit<ComponentProps<"div">, "title"> {
  tone?: keyof typeof tones;
  title?: ReactNode;
}

/** Inline message. Danger alerts are announced immediately to screen readers. */
export function Alert({ tone = "info", title, className, children, ...props }: AlertProps) {
  const t = tones[tone];
  const Icon = t.icon;
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn("flex gap-3 rounded-[var(--radius-control)] border p-4 text-sm", t.box, className)}
      {...props}
    >
      <Icon className={cn("mt-0.5 size-5 shrink-0", t.iconClass)} aria-hidden="true" />
      <div className="flex flex-col gap-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className="leading-relaxed">{children}</div>}
      </div>
    </div>
  );
}
