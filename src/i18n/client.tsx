"use client";

import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react";
import { makeT, type Lang, type TFunction } from "./index";
import { si } from "./si";

const LangContext = createContext<Lang>("en");

/** Makes the language available to client components below it. */
export function LangProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  // The root layout is shared by every language, so the page language is set here.
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  return <LangContext.Provider value={lang}>{children}</LangContext.Provider>;
}

export function useLang(): Lang {
  return useContext(LangContext);
}

/** Translate function for client components. */
export function useT(): TFunction {
  const lang = useLang();
  return useMemo(() => makeT(lang, si), [lang]);
}
