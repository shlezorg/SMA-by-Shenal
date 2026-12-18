import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { footerNav, publicNav } from "@/config/navigation";

export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-white px-4 py-2 font-semibold text-brand-700 shadow focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <SiteHeader nav={publicNav} />
      <main id="main" className="flex flex-1 flex-col">
        {children}
      </main>
      <SiteFooter groups={footerNav} />
    </>
  );
}
