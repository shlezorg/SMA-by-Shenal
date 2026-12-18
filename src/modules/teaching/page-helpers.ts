import { notFound } from "next/navigation";
import { ForbiddenError } from "@/lib/auth/permissions";
import { NotFoundError } from "./content";

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Loads a record for a teacher page. A course the viewer does not teach looks
 * the same as one that does not exist, so its existence is not revealed.
 */
export async function loadOr404<T>(load: () => Promise<T>): Promise<T> {
  try {
    return await load();
  } catch (e) {
    if (e instanceof NotFoundError || e instanceof ForbiddenError) notFound();
    throw e;
  }
}

/** The ?error= message set by a teacher form, trimmed for display. */
export function formError(value: string | string[] | undefined): string | null {
  return typeof value === "string" && value.length > 0 ? value.slice(0, 200) : null;
}
