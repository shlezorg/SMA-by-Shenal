import { Suspense } from "react";
import { Menu } from "lucide-react";
import type { NavItem } from "@/config/navigation";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "./container";
import { Logo } from "./logo";
import { getT } from "@/i18n/server";
import { LanguageSwitch } from "./language-switch";
import { SiteNavLinks, SiteNavList } from "./site-nav-links";

/**
 * Public site header. The mobile menu is a native <details> element, so it
 * works without JavaScript and is keyboard accessible.
 */
export async function SiteHeader({ nav: rawNav, currentPath, showAuth = true }: { nav: NavItem[]; currentPath?: string; showAuth?: boolean }) {
  const { t } = await getT();
  const nav = rawNav.map((i) => ({ ...i, label: t(i.label) }));
  return (
    <header className="sticky top-0 z-40 border-b border-ink-100 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/85">
      <Container className="flex h-18 items-center justify-between gap-4 xl:gap-6">
        <Logo />
        <nav aria-label="Main" className="hidden xl:block">
          <Suspense fallback={<SiteNavList nav={nav} variant="desktop" currentPath={currentPath} />}>
            <SiteNavLinks nav={nav} variant="desktop" currentPath={currentPath} />
          </Suspense>
        </nav>
        <div className="flex items-center gap-2">
          <LanguageSwitch />
          {showAuth && (
            <div className="hidden items-center gap-2 sm:flex">
              <ButtonLink href="/login" variant="secondary" size="sm">
                {t("Log in")}
              </ButtonLink>
              <ButtonLink href="/register" size="sm">
                {t("Sign up")}
              </ButtonLink>
            </div>
          )}
          <details className="group relative xl:hidden">
            <summary
              className="flex size-10 cursor-pointer list-none items-center justify-center rounded-lg text-ink-800 hover:bg-ink-100 [&::-webkit-details-marker]:hidden"
              aria-label={t("Open menu")}
            >
              <Menu className="size-6" aria-hidden="true" />
            </summary>
            <div className="absolute right-0 mt-2 w-64 rounded-[var(--radius-card)] border border-ink-200 bg-white p-2 shadow-[var(--shadow-raised)]">
              <nav aria-label="Mobile">
                <Suspense fallback={<SiteNavList nav={nav} variant="mobile" currentPath={currentPath} />}>
            <SiteNavLinks nav={nav} variant="mobile" currentPath={currentPath} />
          </Suspense>
              </nav>
              {showAuth && (
                <div className="mt-2 grid grid-cols-2 gap-2 border-t border-ink-100 pt-3 sm:hidden">
                  <ButtonLink href="/login" variant="secondary" size="sm">
                    {t("Log in")}
                  </ButtonLink>
                  <ButtonLink href="/register" size="sm">
                    {t("Sign up")}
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
