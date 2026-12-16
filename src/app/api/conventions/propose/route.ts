import { audit, authorize } from "@/lib/auth";
import { handleError, ok, readBody } from "@/lib/api";
import { proposeConvention } from "@/lib/ai/service";
import { rateLimit } from "@/lib/rate-limit";
import { getRepository } from "@/lib/repository";
import { conventionProposeSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Propose les champs d'une convention. N'enregistre rien.
 * Le texte n'est transmis au modèle externe qu'avec une autorisation explicite et une justification,
 * toutes deux consignées au journal d'audit.
 */
export async function POST(request: Request) {
  const target = { action: "convention.propose", resourceType: "convention" };
  const auth = await authorize(request, "conventions:write", target);
  if (auth.denied) return auth.denied;
  const limited = await rateLimit(request, "extract");
  if (limited) return limited;
  const body = await readBody(request, conventionProposeSchema);
  if (body.error) return body.error;
  try {
    const transfer = body.data.externalAi?.authorized === true;
    const proposal = await proposeConvention(await getRepository(), body.data.text, { externalTransfer: transfer });
    await audit(auth.actor, {
      ...target,
      detail: { transfertExterne: transfer && !proposal.warning, ...(transfer ? { justification: body.data.externalAi?.justification ?? "" } : {}) },
    });
    return ok(proposal);
  } catch (error) {
    return handleError(error);
  }
}
