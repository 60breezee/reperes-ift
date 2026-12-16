import { audit, authorize, getScopedData } from "@/lib/auth";
import { computeImpact } from "@/lib/impact";
import { renderImpactCsv } from "@/lib/impact-csv";

export const dynamic = "force-dynamic";

/**
 * Export du tableau d'impact : un seul tableau, UTF-8 avec BOM, séparateur point-virgule.
 * Le contenu suit le périmètre du demandeur : un visiteur n'exporte que les données publiques.
 */
export async function GET(request: Request) {
  const target = { action: "export.impact", resourceType: "export" };
  const auth = await authorize(request, "export:impact", target);
  if (auth.denied) return auth.denied;
  const data = await getScopedData(auth.actor);
  const [events, communities, documents] = await Promise.all([data.listEvents(), data.listCommunities(), data.listDocuments()]);
  const csv = renderImpactCsv(computeImpact(events, communities, documents), events, communities);
  if (auth.actor.userId) await audit(auth.actor, target);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="impact.csv"',
      "Cache-Control": "no-store",
    },
  });
}
