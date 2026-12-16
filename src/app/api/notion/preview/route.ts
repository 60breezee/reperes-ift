import { fail, notFound, ok, handleError } from "@/lib/api";
import { authorize } from "@/lib/auth";
import { eventToNotionBlocks, previewBlocks } from "@/lib/notion/blocks";
import { getRepository } from "@/lib/repository";

export const dynamic = "force-dynamic";

/** Aperçu des blocs Notion qui seraient envoyés pour un événement (?eventId=…). Réservé à ADMIN_IFT : l'aperçu contient les notes internes. */
export async function GET(request: Request) {
  const auth = await authorize(request, "notion:manage", { action: "notion.preview", resourceType: "event" });
  if (auth.denied) return auth.denied;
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
