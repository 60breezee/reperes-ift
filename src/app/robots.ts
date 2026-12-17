import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { originFromHeaders } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const h = await headers();
  const origin = originFromHeaders((name) => h.get(name));
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/gestion", "/connexion", "/compte", "/comptes", "/journal", "/conventions", "/notion"] },
    sitemap: `${origin}/sitemap.xml`,
  };
}
