import { eventImage } from "./brand";
import { formatShortDate, todayIso } from "./dates";
import { CATEGORY_LABELS, EVENT_STATUS, SPACES, type Tone } from "./labels";
import type { Community, ConventionStatus, DocumentRecord, Event, EventReport } from "./types";

/** Libellés courts des conventions, au format « cartel » (petites capitales). */
export const CONVENTION_SHORT: Record<ConventionStatus, { label: string; tone: Tone }> = {
  signee: { label: "Convention active", tone: "ok" },
  "a-signer": { label: "À signer", tone: "warn" },
  "a-renouveler": { label: "À renouveler", tone: "warn" },
  expiree: { label: "Expirée", tone: "err" },
  aucune: { label: "Sans convention", tone: "neutral" },
};

export interface EventView {
  id: string;
  slug: string;
  cote: string;
  title: string;
  category: Event["category"];
  categoryLabel: string;
  space: Event["space"];
  spaceLabel: string;
  venue: string;
  startDate: string;
  endDate: string;
  dateLabel: string;
  /** Étiquette de date structurée : « 19 DÉC · 15:00 ». */
  dateTag: string;
  startTime: string | null;
  month: string;
  /** Statut d'archive affiché sur les cartes. */
  archive: { label: string; tone: Tone };
  year: number;
  status: Event["status"];
  statusLabel: string;
  statusTone: Tone;
  expected: number;
  actual: number | null;
  budgetFcfa: number;
  summary: string;
  communities: { id: string; name: string; slug: string }[];
  convention: { label: string; tone: Tone; documentId: string | null };
  documents: { id: string; title: string; type: DocumentRecord["type"] }[];
  report: EventReport | null;
  notionPageId: string | null;
  syncedAt: string | null;
  image: { src: string; alt: string; credit: string; illustration: boolean };
}

/** Cote d'archive affichée : « N° 2026-0142 ». */
export function coteOf(id: string): string {
  return `N° ${id.replace(/^[A-Z]+-/, "")}`;
}

const MONTHS_SHORT = ["JANV", "FÉVR", "MARS", "AVR", "MAI", "JUIN", "JUIL", "AOÛT", "SEPT", "OCT", "NOV", "DÉC"];

export function dateTagOf(startDate: string, startTime?: string | null): string {
  const day = Number(startDate.slice(8, 10));
  const month = MONTHS_SHORT[Number(startDate.slice(5, 7)) - 1];
  return `${day} ${month}${startTime ? ` · ${startTime}` : ""}`;
}

export function archiveStatusOf(event: Pick<Event, "status" | "startDate" | "endDate" | "report">, today: string): { label: string; tone: Tone } {
  if (event.status === "annule") return { label: "Annulé", tone: "err" };
  if (event.status === "a-valider") return { label: "À valider", tone: "warn" };
  if (event.endDate >= today) return { label: event.startDate <= today ? "Aujourd'hui" : "À venir", tone: "info" };
  return event.report ? { label: "Archivé", tone: "ok" } : { label: "Terminé", tone: "neutral" };
}

export function toEventView(event: Event, communities: Community[], documents: DocumentRecord[], today: string = todayIso()): EventView {
  const partners = event.communityIds
    .map((id) => communities.find((c) => c.id === id))
    .filter((c): c is Community => Boolean(c));
  const docs = documents.filter((d) => d.eventId === event.id);
  const lead = partners[0];
  const conventionDoc =
    docs.find((d) => d.type === "convention") ??
    (lead ? documents.find((d) => d.type === "convention" && d.communityId === lead.id) : undefined);
  const convention = CONVENTION_SHORT[lead?.conventionStatus ?? "aucune"];
  const image = eventImage(event.category, event.space);
  return {
    id: event.id,
    slug: event.slug,
    cote: coteOf(event.id),
    title: event.title,
    category: event.category,
    categoryLabel: CATEGORY_LABELS[event.category],
    space: event.space,
    spaceLabel: SPACES[event.space].label,
    venue: event.venue,
    startDate: event.startDate,
    endDate: event.endDate,
    dateLabel: `${formatShortDate(event.startDate)} ${event.startDate.slice(0, 4)}`,
    dateTag: dateTagOf(event.startDate, event.startTime),
    startTime: event.startTime ?? null,
    month: event.startDate.slice(0, 7),
    archive: archiveStatusOf(event, today),
    year: Number(event.startDate.slice(0, 4)),
    status: event.status,
    statusLabel: EVENT_STATUS[event.status].label,
    statusTone: EVENT_STATUS[event.status].tone,
    expected: event.expectedAttendees,
    actual: event.actualAttendees,
    budgetFcfa: event.budgetFcfa,
    summary: event.summary,
    communities: partners.map((c) => ({ id: c.id, name: c.name, slug: c.slug })),
    convention: { label: convention.label, tone: convention.tone, documentId: conventionDoc?.id ?? null },
    documents: docs.map((d) => ({ id: d.id, title: d.title, type: d.type })),
    report: event.report,
    notionPageId: event.notionPageId,
    syncedAt: event.syncedAt,
    image: { src: image.src, alt: image.alt, credit: image.credit, illustration: Boolean(image.illustration) },
  };
}

export function toEventViews(events: Event[], communities: Community[], documents: DocumentRecord[], today: string = todayIso()): EventView[] {
  return events.map((e) => toEventView(e, communities, documents, today));
}

/** Statistiques d'un lieu pour le cartel du carrousel. */
export function venueStats(events: Event[], space: Event["space"]) {
  const list = events.filter((e) => e.space === space);
  return {
    events: list.length,
    attendees: list.reduce((s, e) => s + (e.actualAttendees ?? 0), 0),
  };
}
