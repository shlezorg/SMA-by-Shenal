import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { Lang } from "@/i18n/provider";
import { getT } from "@/i18n/server";
import { footerNav, publicNav } from "@/config/navigation";

export default async function SiteLayout({ children }: LayoutProps<"/">) {
  const { t } = await getT();
  return (
    <>
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-white px-4 py-2 font-semibold text-brand-700 shadow focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {t("Skip to content")}
      </a>
      <SiteHeader nav={publicNav} />
      <main id="main" className="flex flex-1 flex-col">
        <Lang>{children}</Lang>
      </main>
      <SiteFooter groups={footerNav} />
    </>
  );
}
