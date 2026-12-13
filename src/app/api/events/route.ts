import { requireAdmin } from "@/lib/auth";
import { handleError, ok, readBody, readQuery } from "@/lib/api";
import { getRepository } from "@/lib/repository";
import { eventFiltersSchema, eventInputSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const query = readQuery(request.url, eventFiltersSchema);
  if (query.error) return query.error;
  const repo = await getRepository();
  const events = await repo.listEvents(query.data);
  return ok({ events, total: events.length, mode: repo.kind });
}

export async function POST(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const body = await readBody(request, eventInputSchema);
  if (body.error) return body.error;
  try {
    const repo = await getRepository();
    const event = await repo.createEvent(body.data);
    return ok({ event }, { status: 201 });
  } catch (error) {
    return handleError(error);
  }
}
