"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { NavItem } from "@/config/navigation";

export function PortalNavLinks({ nav, currentPath }: { nav: NavItem[]; currentPath?: string }) {
  const pathname = usePathname();
  const active = currentPath ?? pathname;
  return (
    <ul className="flex flex-col gap-0.5">
      {nav.map((item) => (
        <li key={item.href}>
          <Link
            href={item.href}
            aria-current={active === item.href ? "page" : undefined}
            className="block rounded-lg px-3 py-2 text-[0.9375rem] font-medium text-ink-700 transition-colors hover:bg-ink-100 hover:text-ink-900 aria-[current=page]:bg-brand-50 aria-[current=page]:text-brand-700"
          >
            {item.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}
