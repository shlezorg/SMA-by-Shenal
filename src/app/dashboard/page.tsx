import { redirect } from "next/navigation";
import { homeFor, requireUser } from "@/lib/auth/viewer";

/** Rendered per request: reads the session, search params or live data. */
export const instant = false;

/** Sends each user to the portal for their role. */
export default async function Dashboard() {
  const user = await requireUser("/dashboard");
  redirect(homeFor(user));
}
