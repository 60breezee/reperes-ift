import { isManager, managesEvent } from "@/lib/access/policy";
import { audit, authorize, deny, getScopedData } from "@/lib/auth";
import { handleError, ok, readBody, readQuery } from "@/lib/api";
import { getRepository } from "@/lib/repository";
import type { DocumentInput } from "@/lib/repository";
import { documentFiltersSchema, documentInputSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/** Documents lisibles par le demandeur : publics pour un visiteur, non confidentiels de ses communautés pour un responsable. */
export async function GET(request: Request) {
  const auth = await authorize(request, "documents:read", { action: "document.list", resourceType: "document" });
  if (auth.denied) return auth.denied;
  try {
    const query = readQuery(request.url, documentFiltersSchema);
    if (query.error) return query.error;
    const data = await getScopedData(auth.actor);
    const documents = await data.listDocuments(query.data);
    return ok({ documents, total: documents.length, mode: data.kind }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  const target = { action: "document.create", resourceType: "document" };
  const auth = await authorize(request, "documents:create", target);
  if (auth.denied) return auth.denied;
  const { actor } = auth;
  const body = await readBody(request, documentInputSchema);
  if (body.error) return body.error;
  try {
    const repo = await getRepository();
    let input: DocumentInput = body.data;
    if (isManager(actor)) {
      // Un responsable dépose uniquement le compte rendu d'un événement de ses communautés.
      if (input.type !== "compte-rendu") return deny(request, actor, target, "Un responsable de communauté dépose uniquement des comptes rendus.");
      const event = input.eventId ? await repo.getEvent(input.eventId) : null;
      if (!event || !managesEvent(actor, event)) return deny(request, actor, target, "Rattachez le compte rendu à un événement de l'une de vos communautés.");
      const communityId = input.communityId && actor.communityIds.includes(input.communityId) ? input.communityId : event.communityIds.find((id) => actor.communityIds.includes(id));
      input = { ...input, eventId: event.id, communityId, visibility: "interne" };
    } else if (input.type === "convention") {
      input = { ...input, visibility: "confidentiel" };
    }
    const document = await repo.createDocument(input);
    await audit(actor, { ...target, resourceId: document.id, detail: { type: document.type } });
    return ok({ document }, { status: 201 });
  } catch (error) {
    return handleError(error);
  }
}
