"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { NavItem } from "@/config/navigation";

export function PortalNavLinks({ nav, currentPath }: { nav: NavItem[]; currentPath?: string }) {
  const pathname = usePathname();
  const current = currentPath ?? pathname ?? "";
  // The longest matching entry wins, so /student/courses/x marks "My courses", not "Dashboard".
  const active = nav
    .filter((i) => current === i.href || current.startsWith(`${i.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return (
    <ul className="flex flex-col gap-0.5">
      {nav.map((item) => (
        <li key={item.href}>
          <Link
            href={item.href}
            aria-current={active === item.href ? "page" : undefined}
            className="block rounded-lg px-3 py-2 text-[0.9375rem] font-medium text-ink-700 transition-colors hover:bg-ink-100 hover:text-ink-900 aria-[current=page]:bg-brand-700 aria-[current=page]:font-semibold aria-[current=page]:text-white aria-[current=page]:hover:bg-brand-700 aria-[current=page]:hover:text-white"
          >
            {item.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}
