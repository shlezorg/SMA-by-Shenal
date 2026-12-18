import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { baseUrl } from "@/lib/env";
import { listPublishedCourseSlugs } from "@/modules/public/catalogue";

const PUBLIC_PATHS = ["/", "/courses", "/timetable", "/fees", "/about", "/contact", "/privacy", "/terms"];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const base = baseUrl() ?? "";
  const courses = await listPublishedCourseSlugs(db);
  return [
    ...PUBLIC_PATHS.map((p) => ({ url: `${base}${p === "/" ? "" : p}` || "/" })),
    ...courses.map((c) => ({ url: `${base}/courses/${c.slug}`, lastModified: c.updatedAt })),
  ];
}
