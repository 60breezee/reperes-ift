import { isConfidentialDocument, isManager, managesEvent, projectEvent } from "@/lib/access/policy";
import { audit, authorize, deny } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { handleError, ok, readBody } from "@/lib/api";
import { extractDocument, inferDocumentType, type ExtractionRequest } from "@/lib/ai/service";
import { getRepository } from "@/lib/repository";
import { extractRequestSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const target = { action: "ai.extract", resourceType: "document" };
  const auth = await authorize(request, "ai:extract", target);
  if (auth.denied) return auth.denied;
  const { actor } = auth;
  const limited = await rateLimit(request, "extract");
  if (limited) return limited;
  const body = await readBody(request, extractRequestSchema);
  if (body.error) return body.error;
  try {
    const repo = await getRepository();
    const { externalAi, ...fields } = body.data;
    let req: ExtractionRequest = fields;
    if (isManager(actor)) {
      // Un responsable n'analyse que le compte rendu d'un événement de ses communautés, sans créer de fiche.
      if (fields.documentId || fields.createRecord) return deny(request, actor, target, "Cette opération est réservée à l'administration de l'IFT.");
      const event = fields.eventId ? await repo.getEvent(fields.eventId) : null;
      if (!event || !managesEvent(actor, event)) return deny(request, actor, target, "Rattachez le compte rendu à un événement de l'une de vos communautés.");
      req = { ...fields, eventId: event.id, documentType: "compte-rendu", visibility: "interne" };
    }

    // Convention ou document confidentiel : envoi au modèle externe seulement sur autorisation explicite et justifiée (ADMIN_IFT).
    const existing = req.documentId ? await repo.getDocument(req.documentId) : null;
    const confidential = isConfidentialDocument(existing ?? { type: req.documentType ?? inferDocumentType(req.text ?? ""), visibility: req.visibility });
    const transfer = confidential && !isManager(actor) && externalAi?.authorized === true;
    const result = await extractDocument(repo, { ...req, confidentialTransfer: transfer });
    await audit(actor, {
      ...target,
      resourceId: result.document?.id ?? null,
      detail: {
        moteur: result.engine,
        confidentiel: result.confidential,
        ...(transfer ? { transfertExterne: result.engine === "ia", justification: externalAi?.justification ?? "" } : {}),
      },
    });
    if (result.createdEvent) await audit(actor, { action: "event.create", resourceType: "event", resourceId: result.createdEvent.id, detail: { origine: "document déposé" } });
    const scoped = isManager(actor) && result.createdEvent ? { ...result, createdEvent: projectEvent(result.createdEvent, "manager") } : result;
    return ok(scoped, { status: result.createdEvent ? 201 : 200 });
  } catch (error) {
    return handleError(error);
  }
}
