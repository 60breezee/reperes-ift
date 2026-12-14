import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { getRepository } from "@/lib/repository";
import { originFromHeaders } from "@/lib/site";

export const dynamic = "force-dynamic";

const PAGES: { path: string; changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"]; priority: number }[] = [
  { path: "/", changeFrequency: "weekly", priority: 1 },
  { path: "/evenements", changeFrequency: "weekly", priority: 0.9 },
  { path: "/communautes", changeFrequency: "weekly", priority: 0.8 },
  { path: "/conventions", changeFrequency: "weekly", priority: 0.6 },
  { path: "/impact", changeFrequency: "weekly", priority: 0.7 },
  { path: "/recherche", changeFrequency: "monthly", priority: 0.5 },
  { path: "/notion", changeFrequency: "monthly", priority: 0.3 },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const h = await headers();
  const origin = originFromHeaders((name) => h.get(name));
  const repo = await getRepository();
  const [events, communities] = await Promise.all([repo.listEvents(), repo.listCommunities()]);
  const now = new Date();
  return [
    ...PAGES.map((page) => ({ url: `${origin}${page.path}`, changeFrequency: page.changeFrequency, priority: page.priority, lastModified: now })),
    ...communities.map((community) => ({
      url: `${origin}/communautes/${community.slug}`,
      changeFrequency: "monthly" as const,
      priority: 0.6,
      lastModified: now,
    })),
    ...events.map((event) => ({
      url: `${origin}/evenements/${event.slug}`,
      changeFrequency: "weekly" as const,
      priority: 0.7,
      lastModified: now,
    })),
  ];
}
