import { z } from "zod";
import { isManager, managerEventFields, managerEventUpdateIssue, projectEvent, speakersDetail } from "@/lib/access/policy";
import { audit, authorize, deny, getScopedData } from "@/lib/auth";
import { fail, handleError, notFound, ok, parseBody, readJson } from "@/lib/api";
import { getRepository } from "@/lib/repository";
import type { EventPatch } from "@/lib/repository";
import { eventPatchSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

/** Attestation exigée avec toute liste nominative : les personnes ont consenti à l'enregistrement de leur nom. */
const consentSchema = z.looseObject({ participantsConsent: z.boolean().optional() });

export async function GET(request: Request, { params }: Context) {
  const id = decodeURIComponent((await params).id);
  const target = { action: "event.read", resourceType: "event", resourceId: id };
  const auth = await authorize(request, "events:read", target);
  if (auth.denied) return auth.denied;
  try {
    const found = await (await getScopedData(auth.actor)).findEvent(id);
    if (found.status === "not_found") return notFound("Événement");
    if (found.status === "forbidden") return deny(request, auth.actor, target);
    return ok({ event: found.value });
  } catch (error) {
    return handleError(error);
  }
}

export async function PATCH(request: Request, { params }: Context) {
  const id = decodeURIComponent((await params).id);
  const target = { action: "event.update", resourceType: "event", resourceId: id };
  const auth = await authorize(request, "events:update", target);
  if (auth.denied) return auth.denied;
  const { actor } = auth;
  const raw = await readJson(request);
  if (raw.error) return raw.error;
  const body = parseBody(raw.json, eventPatchSchema);
  if (body.error) return body.error;
  try {
    const repo = await getRepository();
    const current = await repo.getEvent(id);
    if (!current) return notFound("Événement");
    let patch: EventPatch = body.data;
    if (isManager(actor)) {
      const issue = managerEventUpdateIssue(actor, current, body.data);
      if (issue) return deny(request, actor, { ...target, resourceId: current.id }, issue);
      patch = managerEventFields(body.data) as EventPatch;
    }
    const named = Boolean(patch.participants?.length);
    if (named && consentSchema.safeParse(raw.json).data?.participantsConsent !== true) {
      return fail(400, "Attestez que les participants ont consenti à l'enregistrement de leur nom avant d'importer la liste.");
    }
    const event = await repo.updateEvent(current.id, patch);
    if (!event) return notFound("Événement");
    const detail = {
      ...(patch.participants !== undefined ? { listeNominative: named ? "importée" : "retirée", consentementAtteste: named } : {}),
      ...(patch.speakers !== undefined ? speakersDetail(patch.speakers) : {}),
    };
    await audit(actor, { ...target, resourceId: event.id, ...(Object.keys(detail).length ? { detail } : {}) });
    return ok({ event: projectEvent(event, isManager(actor) ? "manager" : "full") });
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(request: Request, { params }: Context) {
  const id = decodeURIComponent((await params).id);
  const target = { action: "event.delete", resourceType: "event", resourceId: id };
  const auth = await authorize(request, "events:delete", target);
  if (auth.denied) return auth.denied;
  try {
    const repo = await getRepository();
    const deleted = await repo.deleteEvent(id);
    if (!deleted) return notFound("Événement");
    await audit(auth.actor, target);
    return ok({ deleted: true });
  } catch (error) {
    return handleError(error);
  }
}
