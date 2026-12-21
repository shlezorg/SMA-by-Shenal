import type { ReactNode } from "react";
import { LangProvider } from "./client";
import { getLang } from "./server";

/** Server wrapper: reads the visitor's language and hands it to client components. */
export async function Lang({ children }: { children: ReactNode }) {
  return <LangProvider lang={await getLang()}>{children}</LangProvider>;
}
