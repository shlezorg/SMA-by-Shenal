import Link from "next/link";
import { cn } from "@/lib/cn";

/**
 * Text wordmark. Replace the mark with the academy's official logo file once
 * it is supplied (expected at public/images/brand/).
 */
export function Logo({ className, inverted = false }: { className?: string; inverted?: boolean }) {
  return (
    <Link href="/" className={cn("inline-flex items-center gap-2.5 rounded-md", className)} aria-label="SMA by Shenal, home">
      <span
        className={cn(
          "flex h-10 min-w-10 items-center justify-center rounded-xl px-2 text-sm font-extrabold tracking-tight",
          inverted ? "bg-white text-brand-700" : "bg-brand-600 text-white",
        )}
        aria-hidden="true"
      >
        SMA
      </span>
      <span className="flex flex-col leading-tight" aria-hidden="true">
        <span className={cn("text-lg font-extrabold tracking-tight", inverted ? "text-white" : "text-ink-900")}>
          SMA by Shenal
        </span>
        <span className={cn("text-xs font-medium", inverted ? "text-brand-100" : "text-ink-500")}>
          Smart Maths Academy
        </span>
      </span>
    </Link>
  );
}
