import { handleError, ok, readBody } from "@/lib/api";
import { generateEventReport } from "@/lib/ai/service";
import { getRepository } from "@/lib/repository";
import { bilanRequestSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const body = await readBody(request, bilanRequestSchema);
  if (body.error) return body.error;
  try {
    return ok(await generateEventReport(await getRepository(), body.data.eventId, body.data.save));
  } catch (error) {
    return handleError(error);
  }
}
