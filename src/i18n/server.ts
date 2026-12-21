import { cookies } from "next/headers";
import { DEFAULT_LANG, isLang, makeT, type Lang, type TFunction } from "./index";
import { si } from "./si";

/** The language for this request: the visitor's cookie, else English. */
export async function getLang(): Promise<Lang> {
  const v = (await cookies()).get("sma-lang")?.value;
  return isLang(v) ? v : DEFAULT_LANG;
}

/** Server-side translate function for the current request. */
export async function getT(): Promise<{ t: TFunction; lang: Lang }> {
  const lang = await getLang();
  return { t: makeT(lang, si), lang };
}
