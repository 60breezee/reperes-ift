import { audit, authorize } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { handleError, ok, readBody } from "@/lib/api";
import { generateEventReport } from "@/lib/ai/service";
import { getRepository } from "@/lib/repository";
import { bilanRequestSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const target = { action: "ai.bilan", resourceType: "event" };
  const auth = await authorize(request, "ai:bilan", target);
  if (auth.denied) return auth.denied;
  const limited = await rateLimit(request, "bilan");
  if (limited) return limited;
  const body = await readBody(request, bilanRequestSchema);
  if (body.error) return body.error;
  try {
    const result = await generateEventReport(await getRepository(), body.data.eventId, body.data.save);
    await audit(auth.actor, { ...target, resourceId: result.event.id, detail: { moteur: result.engine, enregistre: body.data.save } });
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
