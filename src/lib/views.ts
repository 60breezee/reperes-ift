import { isTechCommunity } from "./tech";
import { eventImage } from "./brand";
import { formatShortDate, todayIso } from "./dates";
import { CATEGORY_LABELS, EVENT_STATUS, SPACES, type Tone } from "./labels";
import { posterAlt, posterUrl } from "./poster";
import type { Community, DocumentRecord, Event, EventReport, Speaker } from "./types";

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
  summary: string;
  impactNote: string;
  /** Intervenants transmis au rôle connecté : le public ne reçoit que ceux qui ont donné leur accord. */
  speakers: Speaker[];
  practicalInfo: string;
  infoUrl: string;
  communityIds: string[];
  communities: { id: string; name: string; slug: string }[];
  /** Événement numérique ou porté par une communauté tech. */
  isTech: boolean;
  documents: { id: string; title: string; type: DocumentRecord["type"] }[];
  report: EventReport | null;
  notionPageId: string | null;
  syncedAt: string | null;
  /** Visuel de la fiche : l'affiche envoyée par l'équipe, sinon une affiche officielle ou une photographie du lieu. */
  image: { src: string; alt: string; credit: string };
  /** Affiche envoyée depuis le formulaire, avec ses dimensions, pour l'afficher en entier. */
  poster: { src: string; width: number; height: number } | null;
}

/** Visuel d'un événement. Une affiche envoyée n'a pas de crédit : elle est fournie par l'organisateur. */
export function eventVisual(event: Pick<Event, "slug" | "title" | "category" | "space" | "poster">): { src: string; alt: string; credit: string } {
  if (event.poster) return { src: posterUrl(event.poster.id), alt: posterAlt(event.title), credit: "" };
  const image = eventImage(event.slug, event.category, event.space);
  return { src: image.src, alt: image.alt, credit: image.credit };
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
  return event.report ? { label: "Terminé · bilan", tone: "ok" } : { label: "Terminé", tone: "neutral" };
}

export function toEventView(event: Event, communities: Community[], documents: DocumentRecord[], today: string = todayIso()): EventView {
  const partners = event.communityIds
    .map((id) => communities.find((c) => c.id === id))
    .filter((c): c is Community => Boolean(c));
  const docs = documents.filter((d) => d.eventId === event.id);
  const image = eventVisual(event);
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
    summary: event.summary,
    impactNote: event.impactNote ?? "",
    speakers: event.speakers ?? [],
    practicalInfo: event.practicalInfo ?? "",
    infoUrl: event.infoUrl ?? "",
    communityIds: event.communityIds,
    communities: partners.map((c) => ({ id: c.id, name: c.name, slug: c.slug })),
    isTech: event.category === "numerique" || partners.some(isTechCommunity),
    documents: docs.map((d) => ({ id: d.id, title: d.title, type: d.type })),
    report: event.report,
    notionPageId: event.notionPageId,
    syncedAt: event.syncedAt,
    image,
    poster: event.poster ? { src: image.src, width: event.poster.width, height: event.poster.height } : null,
  };
}

export function toEventViews(events: Event[], communities: Community[], documents: DocumentRecord[], today: string = todayIso()): EventView[] {
  return events.map((e) => toEventView(e, communities, documents, today));
}

/** Nombre d'événements d'un lieu, pour la présentation des espaces. */
export function venueStats(events: Event[], space: Event["space"]) {
  return { events: events.filter((e) => e.space === space).length };
}
