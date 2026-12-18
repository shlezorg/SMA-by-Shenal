import type { RoleName } from "@/generated/prisma/enums";

/** Roles that can open the teacher portal. Each page still checks course access on the server. */
export const TEACHING_ROLES: RoleName[] = ["TEACHER", "ACADEMY_ADMIN", "SUPER_ADMIN"];
