import { z } from "zod";
import { pendingStepOf } from "@/lib/access/service";
import { csrfRefusal, getAccess, getSession, refusal } from "@/lib/auth";
import { handleError, ok, readBody } from "@/lib/api";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const schema = z.object({
  current: z.string().min(1, "Saisissez votre mot de passe actuel.").max(200),
  next: z.string().min(1, "Saisissez le nouveau mot de passe.").max(200),
});

/** Changement de mot de passe par le titulaire. Ses autres sessions sont révoquées. */
export async function POST(request: Request) {
  try {
    const session = await getSession();
    const csrf = csrfRefusal(request, session);
    if (csrf) return csrf;
    if (!session.user || !session.session) return refusal(session.actor);
    const limited = await rateLimit(request, "login");
    if (limited) return limited;
    const body = await readBody(request, schema);
    if (body.error) return body.error;
    const user = await (await getAccess()).changePassword(session.user.id, body.data.current, body.data.next, session.session.id);
    return ok({ pending: pendingStepOf(user) });
  } catch (error) {
    return handleError(error);
  }
}
