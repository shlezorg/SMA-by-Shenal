import type { Viewer } from "./permissions";

/** Where a user lands after signing in. */
export function homeFor(user: Pick<Viewer, "status" | "roles">): string {
  if (user.status !== "ACTIVE") return "/account";
  if (user.roles.includes("SUPER_ADMIN") || user.roles.includes("ACADEMY_ADMIN")) return "/admin";
  if (user.roles.includes("TEACHER")) return "/teacher";
  if (user.roles.includes("STUDENT")) return "/student";
  if (user.roles.includes("PARENT")) return "/parent";
  return "/account";
}
