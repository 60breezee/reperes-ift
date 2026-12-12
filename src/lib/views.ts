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
  title: string;
  category: Event["category"];
  categoryLabel: string;
  space: Event["space"];
  spaceLabel: string;
  venue: string;
  /** Lieu à afficher : précision de lieu, sinon espace de l IFT ; vide si aucun lieu n est communiqué. */
  place: string;
  startDate: string;
  endDate: string;
  dateLabel: string;
  /** Étiquette de date structurée : « 19 DÉC · 08:00 – 17:00 ». */
  dateTag: string;
  startTime: string | null;
  endTime: string | null;
  /** Horaire lisible (« 15:00 – 18:00 »), vide si l'heure n'est pas connue. */
  timeLabel: string;
  month: string;
  /** Statut d'archive affiché sur les cartes. */
  archive: { label: string; tone: Tone };
  year: number;
  status: Event["status"];
  statusLabel: string;
  statusTone: Tone;
  expected: number | null;
  actual: number | null;
  budgetFcfa: number | null;
  summary: string;
  communities: { id: string; name: string; slug: string }[];
  /** Convention du partenaire principal, uniquement si elle est enregistrée. */
  convention: { label: string; tone: Tone; documentId: string | null } | null;
  documents: { id: string; title: string; type: DocumentRecord["type"] }[];
  report: EventReport | null;
  notionPageId: string | null;
  syncedAt: string | null;
  image: { src: string; alt: string; credit: string };
}

const MONTHS_SHORT = ["JANV", "FÉVR", "MARS", "AVR", "MAI", "JUIN", "JUIL", "AOÛT", "SEPT", "OCT", "NOV", "DÉC"];

/** « 15:00 – 18:00 », « 20:00 » ou chaîne vide. */
export function timeLabelOf(startTime?: string | null, endTime?: string | null): string {
  if (!startTime) return "";
  return endTime ? `${startTime} – ${endTime}` : startTime;
}

export function dateTagOf(startDate: string, startTime?: string | null, endTime?: string | null): string {
  const day = Number(startDate.slice(8, 10));
  const month = MONTHS_SHORT[Number(startDate.slice(5, 7)) - 1];
  const time = timeLabelOf(startTime, endTime);
  return `${day} ${month}${time ? ` · ${time}` : ""}`;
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
  const convention = lead?.conventionStatus && lead.conventionStatus !== "aucune" ? CONVENTION_SHORT[lead.conventionStatus] : null;
  const image = eventImage(event.slug, event.category, event.space);
  return {
    id: event.id,
    slug: event.slug,
    title: event.title,
    category: event.category,
    categoryLabel: CATEGORY_LABELS[event.category],
    space: event.space,
    spaceLabel: SPACES[event.space].label,
    venue: event.venue,
    place: event.venue || (event.space === "ift" ? "" : SPACES[event.space].label),
    startDate: event.startDate,
    endDate: event.endDate,
    dateLabel: `${formatShortDate(event.startDate)} ${event.startDate.slice(0, 4)}`,
    dateTag: dateTagOf(event.startDate, event.startTime, event.endTime),
    startTime: event.startTime ?? null,
    endTime: event.endTime ?? null,
    timeLabel: timeLabelOf(event.startTime, event.endTime),
    month: event.startDate.slice(0, 7),
    archive: archiveStatusOf(event, today),
    year: Number(event.startDate.slice(0, 4)),
    status: event.status,
    statusLabel: EVENT_STATUS[event.status].label,
    statusTone: EVENT_STATUS[event.status].tone,
    expected: event.expectedAttendees ?? null,
    actual: event.actualAttendees ?? null,
    budgetFcfa: event.budgetFcfa ?? null,
    summary: event.summary,
    communities: partners.map((c) => ({ id: c.id, name: c.name, slug: c.slug })),
    convention: convention ? { label: convention.label, tone: convention.tone, documentId: conventionDoc?.id ?? null } : null,
    documents: docs.map((d) => ({ id: d.id, title: d.title, type: d.type })),
    report: event.report,
    notionPageId: event.notionPageId,
    syncedAt: event.syncedAt,
    image: { src: image.src, alt: image.alt, credit: image.credit },
  };
}

export function toEventViews(events: Event[], communities: Community[], documents: DocumentRecord[], today: string = todayIso()): EventView[] {
  return events.map((e) => toEventView(e, communities, documents, today));
}

/** Nombre d'événements d'un lieu, pour la présentation des espaces. */
export function venueStats(events: Event[], space: Event["space"]) {
  return { events: events.filter((e) => e.space === space).length };
}
