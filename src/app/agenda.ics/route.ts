import { buildCalendar } from "@/lib/calendar";
import { getRepository } from "@/lib/repository";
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

/** Flux iCal de tous les événements. */
export async function GET(request: Request) {
  const repo = await getRepository();
  const [events, communities] = await Promise.all([repo.listEvents(), repo.listCommunities()]);
  const body = buildCalendar({ events, communities, origin: siteOrigin(request) });
  return calendarResponse(body, "agenda.ics");
}
