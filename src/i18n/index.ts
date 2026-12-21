export const LANGS = ["en", "si"] as const;
export type Lang = (typeof LANGS)[number];
export const LANG_COOKIE = "sma-lang";
export const DEFAULT_LANG: Lang = "en";

export function isLang(v: unknown): v is Lang {
  return v === "en" || v === "si";
}

export type TFunction = (text: string, vars?: Record<string, string | number>) => string;

/**
 * Builds a translate function. English source text is the key; a missing
 * Sinhala entry falls back to the English text, so nothing ever renders blank.
 * `{name}` placeholders are filled from `vars`.
 */
export function makeT(lang: Lang, si: Record<string, string>): TFunction {
  return (text, vars) => {
    const raw = lang === "si" ? (si[text] ?? text) : text;
    return vars ? raw.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : raw;
  };
}
