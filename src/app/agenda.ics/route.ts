import { PUBLIC_ACTOR } from "@/lib/access/roles";
import { getScopedData } from "@/lib/auth";
import { buildCalendar } from "@/lib/calendar";
import { siteOrigin } from "@/lib/site";

export const dynamic = "force-dynamic";

function calendarResponse(body: string, filename: string, status = 200) {
  return new Response(body, {
    status,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

/** Flux iCal des événements publiés. Toujours la version publique : un agenda s'abonne sans session. */
export async function GET(request: Request) {
  const data = await getScopedData(PUBLIC_ACTOR);
  const [events, communities] = await Promise.all([data.listEvents(), data.listCommunities()]);
  const body = buildCalendar({ events, communities, origin: siteOrigin(request) });
  return calendarResponse(body, "agenda.ics");
}
