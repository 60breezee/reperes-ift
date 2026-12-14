import { SPACES } from "./labels";
import { normalize } from "./text";
import type { Community, Event, EventStatus } from "./types";

/** Lomé est à UTC+0 toute l'année, sans heure d'été. */
export const CALENDAR_TZID = "Africa/Lome";

const PRODID = "-//Institut Francais du Togo//Reperes//FR";
const UID_HOST = "reperes.institutfrancais-togo.com";

const encoder = new TextEncoder();

/** Échappe un texte selon RFC 5545 (TEXT). */
export function escapeIcsText(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\r\n|\n|\r/g, "\\n").replace(/;/g, "\\;").replace(/,/g, "\\,");
}

/**
 * Replie une ligne à 75 octets (RFC 5545), sans couper un caractère UTF-8.
 * La suite commence par un espace.
 */
export function foldLine(line: string): string {
  const bytes = encoder.encode(line);
  if (bytes.length <= 75) return line;
  const parts: string[] = [];
  let offset = 0;
  let budget = 75;
  while (offset < bytes.length) {
    let end = Math.min(offset + budget, bytes.length);
    if (end < bytes.length) {
      while (end > offset && (bytes[end]! & 0xc0) === 0x80) end -= 1;
      if (end === offset) end = Math.min(offset + budget, bytes.length);
    }
    parts.push(new TextDecoder().decode(bytes.subarray(offset, end)));
    offset = end;
    budget = 74;
  }
  return parts.map((part, index) => (index === 0 ? part : ` ${part}`)).join("\r\n");
}

function compactDate(iso: string): string {
  return iso.slice(0, 10).replace(/-/g, "");
}

function dateTime(isoDate: string, time: string): string {
  const [hour, minute] = time.split(":");
  return `${compactDate(isoDate)}T${hour}${minute}00`;
}

/** Ajoute des jours à une date ISO, en calendrier grégorien (UTC+0). */
export function addIsoDays(iso: string, days: number): string {
  const [year, month, day] = iso.slice(0, 10).split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
}

function utcStamp(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

const STATUS: Record<EventStatus, string> = {
  annule: "CANCELLED",
  confirme: "CONFIRMED",
  termine: "CONFIRMED",
  planifie: "TENTATIVE",
  brouillon: "TENTATIVE",
  "a-valider": "TENTATIVE",
};

/** Lieu composé uniquement des champs déjà saisis. */
export function eventLocation(event: Pick<Event, "space" | "venue">): string {
  const space = SPACES[event.space].label;
  const venue = event.venue.trim();
  const venueKey = normalize(venue);
  const spaceKey = normalize(space);
  if (!venue || venueKey === spaceKey || venueKey.startsWith(`${spaceKey},`) || venueKey.startsWith(`${spaceKey} `)) return venue || space;
  if (event.space === "ift") return venue;
  return `${space}, ${venue}`;
}

function descriptionOf(event: Event): string {
  return [event.summary.trim(), event.notes.trim()].filter(Boolean).join("\n");
}

function vevent(event: Event, origin: string, communities: Map<string, string>, stamp: string): string {
  const lines = [
    "BEGIN:VEVENT",
    `UID:${event.id}@${UID_HOST}`,
    `DTSTAMP:${stamp}`,
    `SUMMARY:${escapeIcsText(event.title)}`,
    `STATUS:${STATUS[event.status]}`,
  ];
  if (event.startTime) {
    const endTime = event.endTime || event.startTime;
    const endDate = event.endDate >= event.startDate ? event.endDate : event.startDate;
    lines.push(`DTSTART;TZID=${CALENDAR_TZID}:${dateTime(event.startDate, event.startTime)}`);
    lines.push(`DTEND;TZID=${CALENDAR_TZID}:${dateTime(endDate, endTime)}`);
  } else {
    lines.push(`DTSTART;VALUE=DATE:${compactDate(event.startDate)}`);
    lines.push(`DTEND;VALUE=DATE:${compactDate(addIsoDays(event.endDate >= event.startDate ? event.endDate : event.startDate, 1))}`);
  }
  const location = eventLocation(event);
  if (location) lines.push(`LOCATION:${escapeIcsText(location)}`);
  const description = descriptionOf(event);
  if (description) lines.push(`DESCRIPTION:${escapeIcsText(description)}`);
  const partners = event.communityIds.map((id) => communities.get(id)).filter((name): name is string => Boolean(name));
  if (partners.length) lines.push(`COMMENT:${escapeIcsText(partners.join(", "))}`);
  lines.push(`URL:${origin}/evenements/${event.slug}`);
  lines.push("END:VEVENT");
  return lines.map(foldLine).join("\r\n");
}

const VTIMEZONE = [
  "BEGIN:VTIMEZONE",
  `TZID:${CALENDAR_TZID}`,
  "BEGIN:STANDARD",
  "DTSTART:19700101T000000",
  "TZOFFSETFROM:+0000",
  "TZOFFSETTO:+0000",
  "TZNAME:GMT",
  "END:STANDARD",
  "END:VTIMEZONE",
].join("\r\n");

export interface CalendarInput {
  events: Event[];
  communities: Community[];
  origin: string;
  /** Horodatage des composants. Figé dans les essais. */
  now?: Date;
  name?: string;
}

/** Calendrier RFC 5545 (CRLF, fuseau Africa/Lome). */
export function buildCalendar({ events, communities, origin, now = new Date(), name = "Repères — Institut Français du Togo" }: CalendarInput): string {
  const byId = new Map(communities.map((c) => [c.id, c.name]));
  const stamp = utcStamp(now);
  const originClean = origin.replace(/\/$/, "");
  const ordered = [...events].sort((a, b) => a.startDate.localeCompare(b.startDate) || a.title.localeCompare(b.title, "fr"));
  const header = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:${PRODID}`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(name)}`,
    `X-WR-TIMEZONE:${CALENDAR_TZID}`,
  ].map(foldLine);
  const body = [header.join("\r\n"), VTIMEZONE, ...ordered.map((event) => vevent(event, originClean, byId, stamp)), "END:VCALENDAR", ""];
  return body.join("\r\n");
}
