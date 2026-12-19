import type { RoleName } from "@/generated/prisma/enums";

/** Roles that can open the admin portal. Each action checks its own permission. */
export const ADMIN_PORTAL_ROLES: RoleName[] = ["SUPER_ADMIN", "ACADEMY_ADMIN"];
