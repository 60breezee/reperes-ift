import { ok, handleError } from "@/lib/api";
import { authorize, getScopedData } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Indicateurs calculés sur le périmètre du demandeur : aucun chiffre de convention hors administration. */
export async function GET(request: Request) {
  const auth = await authorize(request, "stats:read", { action: "stats.read", resourceType: "stats" });
  if (auth.denied) return auth.denied;
  try {
    const data = await getScopedData(auth.actor);
    return ok({ stats: await data.getStats(), mode: data.kind, scope: auth.actor.role }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleError(error);
  }
}
