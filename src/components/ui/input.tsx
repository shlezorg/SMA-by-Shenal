import { ChevronDown } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

const control =
  "w-full rounded-[var(--radius-control)] border border-ink-400 bg-white px-3.5 text-[0.9375rem] text-ink-900 placeholder:text-ink-400 transition-colors hover:border-ink-500 focus-visible:border-brand-600 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-brand-600/30 disabled:cursor-not-allowed disabled:bg-ink-50 disabled:text-ink-500 aria-invalid:border-danger-700";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(control, "h-11", className)} {...props} />;
}

export function Textarea({ className, rows = 4, ...props }: ComponentProps<"textarea">) {
  return <textarea rows={rows} className={cn(control, "py-2.5 leading-relaxed", className)} {...props} />;
}

export function Select({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <div className={cn("relative", className)}>
      <select className={cn(control, "h-11 appearance-none pr-10")} {...props}>
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute top-1/2 right-3 size-5 -translate-y-1/2 text-ink-500"
        aria-hidden="true"
      />
    </div>
  );
}

export function Checkbox({ className, label, ...props }: Omit<ComponentProps<"input">, "type"> & { label: string }) {
  return (
    <label className={cn("inline-flex cursor-pointer items-start gap-2.5 text-[0.9375rem] text-ink-800", className)}>
      <input
        type="checkbox"
        className="mt-0.5 size-[1.125rem] shrink-0 rounded border-ink-400 accent-brand-600"
        {...props}
      />
      <span>{label}</span>
    </label>
  );
}
