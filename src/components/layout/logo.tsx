import Link from "next/link";
import Image from "next/image";
import { cn } from "@/lib/cn";

/**
 * Wordmark with the academy's cube mark (cut from the official posters;
 * replace public/images/brand/sma-cube.png with the original file if supplied).
 */
export function Logo({ className, inverted = false }: { className?: string; inverted?: boolean }) {
  return (
    <Link href="/" className={cn("inline-flex items-center gap-2.5 rounded-md", className)} aria-label="SMA by Shenal, home">
      <span
        className={cn(
          "flex size-10 items-center justify-center rounded-xl",
          inverted && "bg-white p-1",
        )}
        aria-hidden="true"
      >
        <Image src="/images/brand/sma-cube.png" alt="" width={208} height={205} className="h-auto w-full" />
      </span>
      <span className="flex flex-col leading-tight whitespace-nowrap" aria-hidden="true">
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
