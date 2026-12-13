import { isTechCommunity } from "./tech";
import { CATEGORY_LABELS } from "./labels";
import type { Community, DocumentRecord, Event, EventCategory } from "./types";

/** Types de documents qui valent compte rendu d'un événement. */
export const REPORT_TYPES: DocumentRecord["type"][] = ["compte-rendu", "bilan"];

export interface ImpactRow {
  id: string;
  label: string;
  href: string;
  events: number;
  /** Événements dont la participation est relevée. */
  measured: number;
  attendees: number;
  /** Communauté tech (rubrique « Par communauté »). */
  tech?: boolean;
  /** Précision affichée à côté du libellé (partenaire hors tech). */
  note?: string;
}

export interface ImpactEventRow {
  id: string;
  slug: string;
  title: string;
  startDate: string;
  attendees: number | null;
  impactNote: string;
  documented: boolean;
}

export interface Impact {
  /** Événements pris en compte (hors fiches « À valider »). */
  eventsCount: number;
  eventsToValidate: number;
  eventsWithAttendance: number;
  attendeesTotal: number;
  reportsCount: number;
  documentsCount: number;
  documentedCount: number;
  /** Part des événements documentés par un compte rendu, en pourcentage entier. */
  documentedRate: number;
  events: ImpactEventRow[];
  byCommunity: ImpactRow[];
  byCategory: ImpactRow[];
  notes: ImpactEventRow[];
}

/** Indicateurs d'impact calculés uniquement à partir des fiches enregistrées. */
export function computeImpact(allEvents: Event[], communities: Community[], documents: DocumentRecord[]): Impact {
  const events = allEvents.filter((e) => e.status !== "a-valider");
  const reports = documents.filter((d) => REPORT_TYPES.includes(d.type));
  const documentedIds = new Set(reports.map((d) => d.eventId).filter((id): id is string => Boolean(id)));
  for (const e of events) if (e.report) documentedIds.add(e.id);

  const rows: ImpactEventRow[] = events
    .map((e) => ({
      id: e.id,
      slug: e.slug,
      title: e.title,
      startDate: e.startDate,
      attendees: typeof e.actualAttendees === "number" ? e.actualAttendees : null,
      impactNote: e.impactNote?.trim() ?? "",
      documented: documentedIds.has(e.id),
    }))
    .sort((a, b) => b.startDate.localeCompare(a.startDate));

  const aggregate = (list: Event[]) => ({
    events: list.length,
    measured: list.filter((e) => typeof e.actualAttendees === "number").length,
    attendees: list.reduce((s, e) => s + (e.actualAttendees ?? 0), 0),
  });

  const byCommunity = communities
    .map((c) => ({
      id: c.id,
      label: c.name,
      href: `/communautes/${c.slug}`,
      tech: isTechCommunity(c),
      ...(isTechCommunity(c) ? {} : { note: `partenaire ${c.domain.toLowerCase()}` }),
      ...aggregate(events.filter((e) => e.communityIds.includes(c.id))),
    }))
    .filter((r) => r.events > 0)
    // Communautés tech d'abord : c'est l'objet du portail ; les partenaires culturels restent affichés ensuite.
    .sort((a, b) => Number(b.tech) - Number(a.tech) || b.attendees - a.attendees || b.events - a.events || a.label.localeCompare(b.label, "fr"));

  const categories = [...new Set(events.map((e) => e.category))] as EventCategory[];
  const byCategory = categories
    .map((cat) => ({ id: cat, label: CATEGORY_LABELS[cat], href: `/evenements?categorie=${cat}`, ...aggregate(events.filter((e) => e.category === cat)) }))
    .sort((a, b) => b.attendees - a.attendees || b.events - a.events || a.label.localeCompare(b.label, "fr"));

  const documentedCount = events.filter((e) => documentedIds.has(e.id)).length;
  return {
    eventsCount: events.length,
    eventsToValidate: allEvents.length - events.length,
    eventsWithAttendance: rows.filter((r) => r.attendees !== null).length,
    attendeesTotal: rows.reduce((s, r) => s + (r.attendees ?? 0), 0),
    reportsCount: reports.length,
    documentsCount: documents.length,
    documentedCount,
    documentedRate: events.length ? Math.round((documentedCount / events.length) * 100) : 0,
    events: rows,
    byCommunity,
    byCategory,
    notes: rows.filter((r) => r.impactNote),
  };
}

/** Résumé en une phrase, réutilisé par la Mémoire IA. */
export function describeImpact(impact: Impact): string {
  return [
    `Participants enregistrés : ${impact.attendeesTotal} sur ${impact.eventsWithAttendance} événement${impact.eventsWithAttendance > 1 ? "s" : ""} relevé${impact.eventsWithAttendance > 1 ? "s" : ""}.`,
    `Comptes rendus archivés : ${impact.reportsCount}.`,
    `Événements documentés par un compte rendu : ${impact.documentedCount} sur ${impact.eventsCount} (${impact.documentedRate} %).`,
    impact.notes.length ? `Notes d'impact jeunesse : ${impact.notes.map((n) => `${n.title} — ${n.impactNote}`).join(" ; ")}.` : "Aucune note d'impact jeunesse n'est saisie.",
  ].join(" ");
}
