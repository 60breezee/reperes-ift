import { managerEventCreateIssue, managerEventFields, isManager, projectEvent, speakersDetail } from "@/lib/access/policy";
import { audit, authorize, deny, getScopedData } from "@/lib/auth";
import { handleError, ok, readBody, readQuery } from "@/lib/api";
import { getRepository } from "@/lib/repository";
import type { EventInput } from "@/lib/repository";
import { eventFiltersSchema, eventInputSchema } from "@/lib/schemas";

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
  const body = await readBody(request, eventInputSchema);
  if (body.error) return body.error;
  try {
    let input: EventInput = body.data;
    if (isManager(actor)) {
      const issue = managerEventCreateIssue(actor, body.data);
      if (issue) return deny(request, actor, target, issue);
      input = managerEventFields(body.data) as EventInput;
    }
    const repo = await getRepository();
    const event = await repo.createEvent(input);
    await audit(actor, { ...target, resourceId: event.id, ...(input.speakers?.length ? { detail: speakersDetail(input.speakers) } : {}) });
    return ok({ event: projectEvent(event, isManager(actor) ? "manager" : "full") }, { status: 201 });
  } catch (error) {
    return handleError(error);
  }
}
