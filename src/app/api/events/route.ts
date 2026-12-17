import { managerEventCreateIssue, managerEventFields, isManager, projectEvent, speakersDetail } from "@/lib/access/policy";
import { audit, authorize, deny, getScopedData } from "@/lib/auth";
import { handleError, ok, parseBody, readJson, readQuery } from "@/lib/api";
import { readPosterChange, removePoster, savePoster } from "@/lib/poster-store";
import { getRepository } from "@/lib/repository";
import type { EventInput } from "@/lib/repository";
import { eventFiltersSchema, eventInputSchema } from "@/lib/schemas";
import type { EventPoster } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await authorize(request, "events:read", { action: "event.list", resourceType: "event" });
  if (auth.denied) return auth.denied;
  const query = readQuery(request.url, eventFiltersSchema);
  if (query.error) return query.error;
  try {
    const data = await getScopedData(auth.actor);
    const events = await data.listEvents(query.data);
    return ok({ events, total: events.length, mode: data.kind });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  const target = { action: "event.create", resourceType: "event" };
  const auth = await authorize(request, "events:create", target);
  if (auth.denied) return auth.denied;
  const { actor } = auth;
  const raw = await readJson(request);
  if (raw.error) return raw.error;
  const body = parseBody(raw.json, eventInputSchema);
  if (body.error) return body.error;
  // Affiche enregistrée pendant la requête : retirée si la fiche n'est finalement pas créée.
  let pending: EventPoster | null = null;
  try {
    let input: EventInput = body.data;
    if (isManager(actor)) {
      const issue = managerEventCreateIssue(actor, body.data);
      if (issue) return deny(request, actor, target, issue);
      input = managerEventFields(body.data) as EventInput;
    }
    const change = readPosterChange(raw.json);
    if (change.kind === "upload") pending = await savePoster(change.data);
    const repo = await getRepository();
    const event = await repo.createEvent({ ...input, poster: pending });
    pending = null;
    const detail = { ...(input.speakers?.length ? speakersDetail(input.speakers) : {}), ...(event.poster ? { affiche: "ajoutée" } : {}) };
    await audit(actor, { ...target, resourceId: event.id, ...(Object.keys(detail).length ? { detail } : {}) });
    return ok({ event: projectEvent(event, isManager(actor) ? "manager" : "full") }, { status: 201 });
  } catch (error) {
    await removePoster(pending);
    return handleError(error);
  }
}
