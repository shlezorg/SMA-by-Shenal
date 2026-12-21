import Link from "next/link";
import { Phone } from "lucide-react";
import { FacebookIcon } from "@/components/site/brand-icons";
import { site } from "@/config/site";
import type { NavItem } from "@/config/navigation";
import { Container } from "./container";
import { getT } from "@/i18n/server";
import { Logo } from "./logo";

export async function SiteFooter({ groups }: { groups: { title: string; items: NavItem[] }[] }) {
  const { t } = await getT();
  return (
    <footer className="bg-ink-900 text-ink-200">
      <Container className="grid gap-10 py-14 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div className="flex flex-col gap-4">
          <Logo inverted />
          <p className="max-w-xs text-sm leading-relaxed text-ink-300">
            {t("Online mathematics for Grade 6 to Grade 11.")} {t(site.motto)}
          </p>
          <ul className="flex flex-col gap-2 text-sm">
            <li>
              <a href={site.contact.phoneHref} className="inline-flex items-center gap-2 text-ink-200 hover:text-white">
                <Phone className="size-4" aria-hidden="true" />
                {site.contact.phoneDisplay}
              </a>
            </li>
            <li>
              <a
                href={site.contact.facebookHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-ink-200 hover:text-white"
              >
                <FacebookIcon className="size-4" />
                Facebook
              </a>
            </li>
          </ul>
        </div>
        {groups.map((g) => (
          <nav key={g.title} aria-label={t(g.title)}>
            <p className="mb-3 text-sm font-semibold text-white">{t(g.title)}</p>
            <ul className="flex flex-col gap-2 text-sm">
              {g.items.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className="text-ink-300 transition-colors hover:text-white">
                    {t(item.label)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </Container>
      <div className="border-t border-white/10">
        <Container className="py-5 text-xs text-ink-400">
          {t("© Smart Maths Academy. All rights reserved.")}
        </Container>
      </div>
    </footer>
  );
}
