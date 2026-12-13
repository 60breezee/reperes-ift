import { isAdmin, requireAdmin } from "@/lib/auth";
import { publicEvent } from "@/lib/participants";
import { handleError, notFound, ok, readBody } from "@/lib/api";
import { getRepository } from "@/lib/repository";
import { eventPatchSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Context) {
  const { id } = await params;
  try {
    const repo = await getRepository();
    const event = await repo.getEvent(decodeURIComponent(id));
    return event ? ok({ event: publicEvent(event, await isAdmin()) }) : notFound("Événement");
  } catch (error) {
    return handleError(error);
  }
}

export async function PATCH(request: Request, { params }: Context) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const { id } = await params;
  const body = await readBody(request, eventPatchSchema);
  if (body.error) return body.error;
  try {
    const repo = await getRepository();
    const event = await repo.updateEvent(decodeURIComponent(id), body.data);
    return event ? ok({ event }) : notFound("Événement");
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const { id } = await params;
  const repo = await getRepository();
  const deleted = await repo.deleteEvent(decodeURIComponent(id));
  return deleted ? ok({ deleted: true }) : notFound("Événement");
}
