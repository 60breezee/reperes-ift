import { computeImpact } from "@/lib/impact";
import { renderImpactCsv } from "@/lib/impact-csv";
import { getRepository } from "@/lib/repository";

export const dynamic = "force-dynamic";

/** Export du tableau d'impact (UTF-8, BOM, séparateur point-virgule). */
export async function GET() {
  const repo = await getRepository();
  const [events, communities, documents] = await Promise.all([repo.listEvents(), repo.listCommunities(), repo.listDocuments()]);
  const csv = renderImpactCsv(computeImpact(events, communities, documents), events, communities);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="impact.csv"',
      "Cache-Control": "no-store",
    },
  });
}
