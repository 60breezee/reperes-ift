import { cookies } from "next/headers";
import { ANONYMOUS_SESSION } from "@/lib/access/roles";
import { csrfRefusal, getAccess, getSession, SESSION_COOKIE } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Ferme la session : elle est révoquée en base, puis le cookie est retiré. */
export async function POST(request: Request) {
  try {
    const session = await getSession();
    const csrf = csrfRefusal(request, session);
    if (csrf) return csrf;
    await (await getAccess()).logout(session.token);
    const store = await cookies();
    store.delete(SESSION_COOKIE);
    return ok(ANONYMOUS_SESSION);
  } catch (error) {
    return handleError(error);
  }
}
