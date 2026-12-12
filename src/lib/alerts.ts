import { daysBetween, todayIso } from "./dates";
import type { Community, DocumentRecord } from "./types";

export const CONVENTION_ALERT_WINDOW_DAYS = 60;

export interface ConventionAlert {
  communityId: string;
  communityName: string;
  communitySlug: string;
  endDate: string;
  /** Jours restants avant l'échéance (négatif si déjà expirée). */
  daysLeft: number;
  severity: "critique" | "attention";
  /** Convention archivée correspondante, si elle existe. */
  documentId: string | null;
  message: string;
}

/**
 * Conventions qui arrivent à échéance dans la fenêtre donnée (60 jours par défaut).
 * Critique : 30 jours ou moins. Les conventions déjà expirées depuis plus de 30 jours sont ignorées.
 */
export function getExpiringConventions(
  communities: Community[],
  documents: DocumentRecord[],
  options: { today?: string; withinDays?: number } = {},
): ConventionAlert[] {
  const today = options.today ?? todayIso();
  const within = options.withinDays ?? CONVENTION_ALERT_WINDOW_DAYS;

  return communities
    .filter((c) => c.conventionEndDate && c.conventionStatus !== "aucune")
    .map((c) => {
      const endDate = c.conventionEndDate as string;
      const daysLeft = daysBetween(today, endDate);
      const doc = documents
        .filter((d) => d.type === "convention" && d.communityId === c.id)
        .sort((a, b) => b.date.localeCompare(a.date))[0];
      const message =
        daysLeft < 0
          ? `Convention expirée depuis ${-daysLeft} jour${-daysLeft > 1 ? "s" : ""}.`
          : daysLeft === 0
            ? "La convention expire aujourd'hui."
            : `La convention expire dans ${daysLeft} jour${daysLeft > 1 ? "s" : ""}.`;
      return {
        communityId: c.id,
        communityName: c.name,
        communitySlug: c.slug,
        endDate,
        daysLeft,
        severity: daysLeft <= 30 ? "critique" : "attention",
        documentId: doc?.id ?? null,
        message,
      } satisfies ConventionAlert;
    })
    .filter((a) => a.daysLeft <= within && a.daysLeft >= -30)
    .sort((a, b) => a.daysLeft - b.daysLeft);
}
