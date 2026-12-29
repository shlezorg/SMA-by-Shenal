"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { NavItem } from "@/config/navigation";
import { cn } from "@/lib/cn";

export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

const styles = {
  desktop:
    "rounded-lg px-2.5 py-2 text-[0.9375rem] font-medium whitespace-nowrap text-ink-700 transition-colors hover:bg-ink-100 hover:text-ink-900 aria-[current=page]:bg-brand-50 aria-[current=page]:text-brand-700",
  mobile: "block rounded-lg px-3 py-2.5 font-medium text-ink-800 hover:bg-ink-100 aria-[current=page]:bg-brand-50 aria-[current=page]:text-brand-700",
};

type Props = { nav: NavItem[]; variant: "desktop" | "mobile"; currentPath?: string };

/**
 * Public navigation links with the current page marked. On mobile, choosing a
 * link also closes the surrounding <details> menu.
 */
export function SiteNavLinks({ nav, variant, currentPath }: Props) {
  const pathname = usePathname();
  return <SiteNavList nav={nav} variant={variant} currentPath={currentPath ?? pathname ?? ""} />;
}

/** The same links without reading the URL: the prerendered fallback. */
export function SiteNavList({ nav, variant, currentPath = "" }: Props) {
  return (
    <ul className={cn("flex", variant === "desktop" ? "items-center gap-1" : "flex-col")}>
      {nav.map((item) => (
        <li key={item.href}>
          <Link
            href={item.href}
            aria-current={isActivePath(currentPath, item.href) ? "page" : undefined}
            className={styles[variant]}
            onClick={
              variant === "mobile"
                ? (e) => e.currentTarget.closest("details")?.removeAttribute("open")
                : undefined
            }
          >
            {item.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}
