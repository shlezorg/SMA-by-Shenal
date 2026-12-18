import type { MetadataRoute } from "next";
import { baseUrl, env } from "@/lib/env";

/** Preview deployments are never indexed; production keeps portals and APIs out. */
export default function robots(): MetadataRoute.Robots {
  const e = env();
  const base = baseUrl(e);
  if (e.VERCEL_ENV && e.VERCEL_ENV !== "production") {
    return { rules: { userAgent: "*", disallow: "/" } };
  }
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/account", "/dashboard", "/student", "/teacher", "/parent", "/admin", "/design-system", "/reset-password"],
    },
    ...(base && { sitemap: `${base}/sitemap.xml` }),
  };
}
