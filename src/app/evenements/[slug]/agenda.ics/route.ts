import { buildCalendar } from "@/lib/calendar";
import { getRepository } from "@/lib/repository";
import { siteOrigin } from "@/lib/site";

export const dynamic = "force-dynamic";

/** Fichier iCal d'un seul événement. */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const repo = await getRepository();
  const event = await repo.getEvent(decodeURIComponent(slug));
  if (!event) {
    return new Response("Événement introuvable.\n", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
  const communities = await repo.listCommunities();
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
