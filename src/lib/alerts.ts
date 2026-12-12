import { daysBetween, todayIso } from "./dates";
import type { Community, Convention } from "./types";

export const CONVENTION_ALERT_WINDOW_DAYS = 60;

export interface ConventionAlert {
  conventionId: string;
  conventionTitle: string;
  communityId: string;
  communityName: string;
  communitySlug: string;
  endDate: string;
  /** Jours restants avant l'échéance (négatif si déjà dépassée). */
  daysLeft: number;
  severity: "critique" | "attention";
  message: string;
}

/**
 * Conventions dont l'échéance tombe dans la fenêtre donnée (60 jours par défaut).
 * Critique : 30 jours ou moins. Les échéances dépassées depuis plus de 30 jours sont ignorées.
 */
export function getExpiringConventions(
  conventions: Convention[],
  communities: Pick<Community, "id" | "name" | "slug">[],
  options: { today?: string; withinDays?: number } = {},
): ConventionAlert[] {
  const today = options.today ?? todayIso();
  const within = options.withinDays ?? CONVENTION_ALERT_WINDOW_DAYS;
  const byId = new Map(communities.map((c) => [c.id, c]));

  return conventions
    .filter((c): c is Convention & { endDate: string } => Boolean(c.endDate))
    .map((c) => {
      const daysLeft = daysBetween(today, c.endDate);
      const community = byId.get(c.communityId);
      const message =
        daysLeft < 0
          ? `Échéance dépassée depuis ${-daysLeft} jour${-daysLeft > 1 ? "s" : ""}.`
          : daysLeft === 0
            ? "La convention arrive à échéance aujourd'hui."
            : `Échéance dans ${daysLeft} jour${daysLeft > 1 ? "s" : ""}.`;
      return {
        conventionId: c.id,
        conventionTitle: c.title,
        communityId: c.communityId,
        communityName: community?.name ?? "Communauté retirée",
        communitySlug: community?.slug ?? "",
        endDate: c.endDate,
        daysLeft,
        severity: daysLeft <= 30 ? "critique" : "attention",
        message,
      } satisfies ConventionAlert;
    })
    .filter((a) => a.daysLeft <= within && a.daysLeft >= -30)
    .sort((a, b) => a.daysLeft - b.daysLeft);
}
