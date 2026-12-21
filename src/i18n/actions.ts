"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/viewer";
import { isLang, LANG_COOKIE } from "./index";

/** Remembers the language in a cookie, and on the account when signed in. */
export async function setLanguageAction(formData: FormData) {
  const lang = formData.get("lang");
  if (!isLang(lang)) return;
  (await cookies()).set(LANG_COOKIE, lang, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    httpOnly: false,
  });
  const viewer = await getCurrentUser();
  if (viewer) await db.user.update({ where: { id: viewer.id }, data: { preferredLang: lang } });
  revalidatePath("/", "layout");
}
