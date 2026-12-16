import { audit, authorize } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { getActiveNotion } from "@/lib/notion/server";
import { importEventsFromNotion, NotionSyncError } from "@/lib/notion/sync";
import { getRepository } from "@/lib/repository";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const target = { action: "notion.import", resourceType: "event" };
  const auth = await authorize(request, "notion:manage", target);
  if (auth.denied) return auth.denied;
  try {
    const active = await getActiveNotion();
    const result = await importEventsFromNotion(await getRepository(), active);
    await audit(auth.actor, target);
    return ok(result);
  } catch (error) {
    if (error instanceof NotionSyncError) return fail(502, error.message);
    return handleError(error);
  }
}
