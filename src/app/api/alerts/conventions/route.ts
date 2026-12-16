import { fail, ok, handleError } from "@/lib/api";
import { CONVENTION_ALERT_WINDOW_DAYS } from "@/lib/alerts";
import { audit, authorize } from "@/lib/auth";
import { getRepository } from "@/lib/repository";

export const dynamic = "force-dynamic";

/** Conventions arrivant à échéance (ADMIN_IFT). Paramètre facultatif : ?within=60 (jours, 1 à 365). */
export async function GET(request: Request) {
  const target = { action: "convention.alerts", resourceType: "convention" };
  const auth = await authorize(request, "conventions:read", target);
  if (auth.denied) return auth.denied;
  try {
    const raw = new URL(request.url).searchParams.get("within");
    const within = raw ? Number(raw) : CONVENTION_ALERT_WINDOW_DAYS;
    if (!Number.isInteger(within) || within < 1 || within > 365) {
      return fail(400, "Le paramètre « within » doit être un nombre de jours entre 1 et 365.");
    }
    const repo = await getRepository();
    const alerts = await repo.getConventionAlerts({ withinDays: within });
    await audit(auth.actor, { ...target, detail: { total: alerts.length } });
    return ok({ alerts, total: alerts.length, withinDays: within }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleError(error);
  }
}
