import { requireAdmin } from "@/lib/auth";
import { fail, handleError, ok, readBody } from "@/lib/api";
import { getActiveNotion } from "@/lib/notion/server";
import { exportEventToNotion, NotFoundError, NotionSyncError } from "@/lib/notion/sync";
import { getRepository } from "@/lib/repository";
import { notionExportSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const body = await readBody(request, notionExportSchema);
  if (body.error) return body.error;
  try {
    const active = await getActiveNotion();
    return ok(await exportEventToNotion(await getRepository(), body.data.eventId, active));
  } catch (error) {
    if (error instanceof NotFoundError) return fail(404, error.message);
    if (error instanceof NotionSyncError) return fail(502, error.message);
    return handleError(error);
  }
}
