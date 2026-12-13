import { requireAdmin } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { getActiveNotion } from "@/lib/notion/server";
import { importEventsFromNotion, NotionSyncError } from "@/lib/notion/sync";
import { getRepository } from "@/lib/repository";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST() {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const active = await getActiveNotion();
    return ok(await importEventsFromNotion(await getRepository(), active));
  } catch (error) {
    if (error instanceof NotionSyncError) return fail(502, error.message);
    return handleError(error);
  }
}
