import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { pendingStepOf } from "@/lib/access/service";
import { csrfTokenFor } from "@/lib/access/tokens";
import { getAccess, sameOrigin, SESSION_COOKIE, sessionCookieOptions } from "@/lib/auth";
import { fail, handleError, ok, readBody } from "@/lib/api";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const schema = z.object({
  email: z.string().trim().min(1, "Saisissez votre adresse e-mail.").max(254),
  password: z.string().min(1, "Saisissez votre mot de passe.").max(200),
});

/** Même réponse pour un compte inconnu, désactivé ou un mot de passe erroné : rien ne révèle l'existence d'un compte. */
const INVALID = "Adresse e-mail ou mot de passe incorrect.";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return fail(403, "Requête refusée : origine non reconnue.");
  const limited = await rateLimit(request, "login");
  if (limited) return limited;
  const body = await readBody(request, schema);
  if (body.error) return body.error;
  try {
    const access = await getAccess();
    if ((await access.ensureBootstrapAdmin()) === "missing") {
      return fail(503, "Aucun compte administrateur n'est encore configuré sur ce serveur.");
    }
    const result = await access.login(body.data.email, body.data.password);
    if (result.status === "locked") {
      return NextResponse.json(
        { error: "Trop de tentatives de connexion. Ce compte est verrouillé quelques minutes : réessayez plus tard.", code: "LOGIN_LOCKED" },
        { status: 429, headers: { "Retry-After": String(result.retryAfterSeconds) } },
      );
    }
    if (result.status === "invalid") return fail(401, INVALID);
    const store = await cookies();
    store.set(SESSION_COOKIE, result.token, sessionCookieOptions());
    const { user } = result;
    return ok(
      {
        user: { id: user.id, name: user.name, email: user.email, role: user.role, communityIds: user.role === "COMMUNITY_MANAGER" ? user.communityIds : [] },
        pending: pendingStepOf(user),
        csrfToken: csrfTokenFor(result.token),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleError(error);
  }
}
