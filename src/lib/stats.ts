import type { ConventionAlert } from "./alerts";
import { computeImpact } from "./impact";
import type { DashboardStats } from "./repository/types";
import type { Community, Convention, DocumentRecord, Event } from "./types";

export interface StatsSource {
  events: Event[];
  communities: Community[];
  documents: DocumentRecord[];
  conventions: Convention[];
  alerts: ConventionAlert[];
}

/** Indicateurs du tableau de bord, calculés sur les seules fiches fournies (donc sur le périmètre du demandeur). */
export function computeStats(source: StatsSource, today: string): DashboardStats {
  const impact = computeImpact(source.events, source.communities, source.documents);
  const events = source.events.filter((e) => e.status !== "a-valider");
  return {
    communitiesTotal: source.communities.length,
    eventsTotal: impact.eventsCount,
    eventsPast: events.filter((e) => e.endDate < today).length,
    eventsUpcoming: events.filter((e) => e.endDate >= today && e.status !== "annule").length,
    eventsToValidate: impact.eventsToValidate,
    conventionsTotal: source.conventions.length,
    conventionsSigned: source.conventions.filter((c) => c.status === "signee").length,
    conventionAlerts: source.alerts.length,
    reportsTotal: impact.reportsCount,
    documentsTotal: impact.documentsCount,
    eventsDocumented: impact.documentedCount,
    documentedRate: impact.documentedRate,
    attendeesTotal: impact.attendeesTotal,
    eventsWithAttendance: impact.eventsWithAttendance,
  };
}
