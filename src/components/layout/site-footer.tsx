import Link from "next/link";
import type { NavItem } from "@/config/navigation";
import { Container } from "./container";
import { Logo } from "./logo";

export function SiteFooter({ groups }: { groups: { title: string; items: NavItem[] }[] }) {
  return (
    <footer className="bg-ink-900 text-ink-200">
      <Container className="grid gap-10 py-14 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div className="flex flex-col gap-4">
          <Logo inverted />
          <p className="max-w-xs text-sm leading-relaxed text-ink-300">
            Step-by-step mathematics for Sri Lankan school students.
          </p>
        </div>
        {groups.map((g) => (
          <nav key={g.title} aria-label={g.title}>
            <p className="mb-3 text-sm font-semibold text-white">{g.title}</p>
            <ul className="flex flex-col gap-2 text-sm">
              {g.items.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className="text-ink-300 transition-colors hover:text-white">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </Container>
      <div className="border-t border-white/10">
        <Container className="py-5 text-xs text-ink-400">
          © Smart Maths Academy. All rights reserved.
        </Container>
      </div>
    </footer>
  );
}
