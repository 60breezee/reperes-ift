import { rateLimit } from "@/lib/rate-limit";
import { requireAdmin } from "@/lib/auth";
import { handleError, ok, readBody } from "@/lib/api";
import { extractDocument } from "@/lib/ai/service";
import { getRepository } from "@/lib/repository";
import { extractRequestSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const limited = await rateLimit(request, "extract");
  if (limited) return limited;
  const body = await readBody(request, extractRequestSchema);
  if (body.error) return body.error;
  try {
    const result = await extractDocument(await getRepository(), body.data);
    return ok(result, { status: result.createdEvent ? 201 : 200 });
  } catch (error) {
    return handleError(error);
  }
}
