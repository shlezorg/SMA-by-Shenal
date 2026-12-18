import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/viewer";
import { db } from "@/lib/db";
import { isStorageConfigured, presignDownload } from "@/lib/storage";
import { authorizeFileDownload } from "@/modules/teaching/files";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Permission-checked file download. Files live in private R2 storage; after
 * the lesson access check this redirects to a signed URL valid for 2 minutes.
 * Anyone without access gets the same 404 as a missing file.
 */
export async function GET(_req: Request, ctx: RouteContext<"/api/files/[id]">) {
  const { id } = await ctx.params;
  const notFound = () => new NextResponse("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  if (!UUID.test(id) || !isStorageConfigured()) return notFound();

  const file = await authorizeFileDownload(db, await getCurrentUser(), id);
  if (!file) return notFound();

  const inline = file.mimeType === "application/pdf" || file.mimeType.startsWith("image/");
  const url = await presignDownload(file.key, file.name, inline);
  return NextResponse.redirect(url, { status: 302, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}
