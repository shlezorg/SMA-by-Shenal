import Image from "next/image";
import { cn } from "@/lib/cn";

const sizes = { sm: 32, md: 40, lg: 56, xl: 96 } as const;

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0]![0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1]![0] ?? "") : "";
  return (first + last).toUpperCase();
}

export interface AvatarProps {
  name: string;
  src?: string | null;
  size?: keyof typeof sizes;
  className?: string;
}

/** Photo when one exists, otherwise the person's initials (never a stock face). */
export function Avatar({ name, src, size = "md", className }: AvatarProps) {
  const px = sizes[size];
  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-100 font-semibold text-brand-800",
        className,
      )}
      style={{ width: px, height: px, fontSize: px * 0.38 }}
    >
      {src ? (
        <Image src={src} alt={name} fill sizes={`${px}px`} className="object-cover object-top" />
      ) : (
        <span aria-label={name} role="img">
          {initials(name)}
        </span>
      )}
    </span>
  );
}
