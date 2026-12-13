import { fail, ok, handleError } from "@/lib/api";
import { CONVENTION_ALERT_WINDOW_DAYS } from "@/lib/alerts";
import { getRepository } from "@/lib/repository";

export const dynamic = "force-dynamic";

/** Conventions arrivant à échéance. Paramètre facultatif : ?within=60 (jours, 1 à 365). */
export async function GET(request: Request) {
  try {
    const raw = new URL(request.url).searchParams.get("within");
    const within = raw ? Number(raw) : CONVENTION_ALERT_WINDOW_DAYS;
    if (!Number.isInteger(within) || within < 1 || within > 365) {
      return fail(400, "Le paramètre « within » doit être un nombre de jours entre 1 et 365.");
    }
    const repo = await getRepository();
    const alerts = await repo.getConventionAlerts({ withinDays: within });
    return ok({ alerts, total: alerts.length, withinDays: within });
  } catch (error) {
    return handleError(error);
  }
}
