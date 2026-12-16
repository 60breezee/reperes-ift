import { z } from "zod";
import { pendingStepOf } from "@/lib/access/service";
import { csrfRefusal, getAccess, getSession, refusal } from "@/lib/auth";
import { handleError, ok, readBody } from "@/lib/api";

export const dynamic = "force-dynamic";

const schema = z.object({ accept: z.literal(true, "Cochez la case pour donner votre accord.") });

/** Consentement explicite du titulaire au traitement de ses données de compte. */
export async function POST(request: Request) {
  try {
    const session = await getSession();
    const csrf = csrfRefusal(request, session);
    if (csrf) return csrf;
    if (!session.user) return refusal(session.actor);
    const body = await readBody(request, schema);
    if (body.error) return body.error;
    const user = await (await getAccess()).acceptConsent(session.user.id);
    return ok({ pending: pendingStepOf(user) });
  } catch (error) {
    return handleError(error);
  }
}
