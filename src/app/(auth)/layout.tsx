import { LanguageSwitch } from "@/components/layout/language-switch";
import { Lang } from "@/i18n/provider";
import { Logo } from "@/components/layout/logo";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="flex flex-1 flex-col items-center bg-brand-50/60 px-4 py-10 sm:py-16">
      <div className="w-full max-w-lg">
        <div className="mb-8 flex items-center justify-between gap-3">
          <Logo />
          <LanguageSwitch />
        </div>
        <Lang>{children}</Lang>
      </div>
    </main>
  );
}
