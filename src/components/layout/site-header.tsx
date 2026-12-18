import Link from "next/link";
import { Menu } from "lucide-react";
import type { NavItem } from "@/config/navigation";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "./container";
import { Logo } from "./logo";

/**
 * Public site header. The mobile menu is a native <details> element, so it
 * works without JavaScript and is keyboard accessible.
 */
export function SiteHeader({ nav, currentPath, showAuth = true }: { nav: NavItem[]; currentPath?: string; showAuth?: boolean }) {
  return (
    <header className="sticky top-0 z-40 border-b border-ink-100 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/85">
      <Container className="flex h-18 items-center justify-between gap-6">
        <Logo />
        <nav aria-label="Main" className="hidden lg:block">
          <ul className="flex items-center gap-1">
            {nav.map((item) => {
              const active = currentPath === item.href;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className="rounded-lg px-3.5 py-2 text-[0.9375rem] font-medium text-ink-700 transition-colors hover:bg-ink-100 hover:text-ink-900 aria-[current=page]:bg-brand-50 aria-[current=page]:text-brand-700"
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="flex items-center gap-2">
          {showAuth && (
            <div className="hidden items-center gap-2 sm:flex">
              <ButtonLink href="/login" variant="secondary" size="sm">
                Log in
              </ButtonLink>
              <ButtonLink href="/register" size="sm">
                Register
              </ButtonLink>
            </div>
          )}
          <details className="group relative lg:hidden">
            <summary
              className="flex size-10 cursor-pointer list-none items-center justify-center rounded-lg text-ink-800 hover:bg-ink-100 [&::-webkit-details-marker]:hidden"
              aria-label="Open menu"
            >
              <Menu className="size-6" aria-hidden="true" />
            </summary>
            <div className="absolute right-0 mt-2 w-64 rounded-[var(--radius-card)] border border-ink-200 bg-white p-2 shadow-[var(--shadow-raised)]">
              <nav aria-label="Mobile">
                <ul className="flex flex-col">
                  {nav.map((item) => (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={currentPath === item.href ? "page" : undefined}
                        className="block rounded-lg px-3 py-2.5 font-medium text-ink-800 hover:bg-ink-100 aria-[current=page]:text-brand-700"
                      >
                        {item.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
              {showAuth && (
                <div className="mt-2 grid grid-cols-2 gap-2 border-t border-ink-100 pt-3 sm:hidden">
                  <ButtonLink href="/login" variant="secondary" size="sm">
                    Log in
                  </ButtonLink>
                  <ButtonLink href="/register" size="sm">
                    Register
                  </ButtonLink>
                </div>
              )}
            </div>
          </details>
        </div>
      </Container>
    </header>
  );
}
