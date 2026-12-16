import { PUBLIC_ACTOR } from "@/lib/access/roles";
import { getScopedData } from "@/lib/auth";
import { buildCalendar } from "@/lib/calendar";
import { siteOrigin } from "@/lib/site";

export const dynamic = "force-dynamic";

/** Fichier iCal d'un seul événement publié (version publique de la fiche). */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await getScopedData(PUBLIC_ACTOR);
  const found = await data.findEvent(decodeURIComponent(slug));
  if (found.status !== "ok") {
    return new Response("Événement introuvable.\n", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
  const event = found.value;
  const communities = await data.listCommunities();
  const filename = `${event.slug}.ics`;
  const body = buildCalendar({ events: [event], communities, origin: siteOrigin(request), name: event.title });
  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
