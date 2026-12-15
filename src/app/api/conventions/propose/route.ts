import { requireAdmin } from "@/lib/auth";
import { handleError, ok, readBody } from "@/lib/api";
import { proposeConvention } from "@/lib/ai/service";
import { rateLimit } from "@/lib/rate-limit";
import { getRepository } from "@/lib/repository";
import { conventionProposeSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Propose les champs d'une convention. N'enregistre rien. */
export async function POST(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const limited = await rateLimit(request, "extract");
  if (limited) return limited;
  const body = await readBody(request, conventionProposeSchema);
  if (body.error) return body.error;
  try {
    const proposal = await proposeConvention(await getRepository(), body.data.text);
    return ok(proposal);
  } catch (error) {
    return handleError(error);
  }
}
