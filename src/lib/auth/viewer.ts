import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { RoleName } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { getAuth } from "./server";
import type { Viewer } from "./permissions";

export { homeFor } from "./home";

export interface CurrentUser extends Viewer {
  name: string;
  email: string;
  image: string | null;
}

/**
 * The signed-in user for this request, with status and roles read fresh from
 * the database (so a suspension takes effect immediately). Cached per request.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) return null;
  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, email: true, image: true, status: true, roles: { select: { role: true } } },
  });
  if (!user) return null;
  return { ...user, roles: user.roles.map((r) => r.role) };
});

/** Requires a signed-in user of any status; otherwise sends them to log in. */
export async function requireUser(next?: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  return user;
}

/**
 * Requires an ACTIVE user holding one of the roles. Pending, suspended or
 * deactivated users go to their account page, which explains why.
 */
export async function requireRole(roles: RoleName[], next?: string): Promise<CurrentUser> {
  const user = await requireUser(next);
  if (user.status !== "ACTIVE") redirect("/account");
  if (!user.roles.some((r) => roles.includes(r))) redirect("/account?denied=1");
  return user;
}
