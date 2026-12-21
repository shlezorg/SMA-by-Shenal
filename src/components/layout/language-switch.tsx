import { setLanguageAction } from "@/i18n/actions";
import { getLang } from "@/i18n/server";
import { cn } from "@/lib/cn";

/**
 * English / සිංහල switch. A plain form, so it works without JavaScript; the
 * choice is stored in a cookie and, when signed in, on the account.
 */
export async function LanguageSwitch({ className }: { className?: string }) {
  const lang = await getLang();
  const options = [
    { value: "en", label: "English", short: "EN" },
    { value: "si", label: "සිංහල", short: "සිං" },
  ] as const;
  return (
    <form action={setLanguageAction} className={cn("inline-flex rounded-lg border border-ink-200 bg-white p-0.5 text-sm", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="submit"
          name="lang"
          value={o.value}
          lang={o.value}
          aria-pressed={lang === o.value}
          aria-label={o.label}
          className={cn(
            "rounded-md px-2 py-1 font-medium whitespace-nowrap transition-colors sm:px-2.5",
            lang === o.value ? "bg-brand-600 text-white" : "text-ink-700 hover:bg-ink-100",
          )}
        >
          <span className="sm:hidden" aria-hidden="true">{o.short}</span>
          <span className="hidden sm:inline" aria-hidden="true">{o.label}</span>
        </button>
      ))}
    </form>
  );
}
