import { fail, notFound, ok, handleError } from "@/lib/api";
import { eventToNotionBlocks, previewBlocks } from "@/lib/notion/blocks";
import { getRepository } from "@/lib/repository";

export const dynamic = "force-dynamic";

/** Aperçu des blocs Notion qui seraient envoyés pour un événement (?eventId=…). */
export async function GET(request: Request) {
  try {
    const eventId = new URL(request.url).searchParams.get("eventId");
    if (!eventId) return fail(400, "Paramètre « eventId » manquant.");
    const repo = await getRepository();
    const event = await repo.getEvent(eventId);
    if (!event) return notFound("Événement");
    const blocks = eventToNotionBlocks(event, await repo.listCommunities());
    return ok({ eventId: event.id, blocksCount: blocks.length, preview: previewBlocks(blocks), blocks });
  } catch (error) {
    return handleError(error);
  }
}
