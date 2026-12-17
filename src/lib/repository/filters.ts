import { normalize } from "../text";
import type { Community, DocumentRecord, Event } from "../types";
import type { CommunityFilters, DocumentFilters, EventFilters } from "./types";

/**
 * Filtres et tris des listes, partagés par le dépôt et par la lecture filtrée par rôle :
 * une recherche ne porte ainsi que sur les champs que le demandeur a le droit de lire.
 */
export function filterEvents<T extends Event>(events: T[], filters: EventFilters = {}): T[] {
  const q = filters.q ? normalize(filters.q).trim() : "";
  const list = events.filter((e) => {
    if (filters.category && e.category !== filters.category) return false;
    if (filters.status && e.status !== filters.status) return false;
    if (filters.space && e.space !== filters.space) return false;
    if (filters.communityId && !e.communityIds.includes(filters.communityId)) return false;
    if (filters.from && e.endDate < filters.from) return false;
    if (filters.to && e.startDate > filters.to) return false;
    if (filters.year && !(e.startDate.startsWith(String(filters.year)) || e.endDate.startsWith(String(filters.year))))
      return false;
    if (filters.hasReport !== undefined && Boolean(e.report) !== filters.hasReport) return false;
    if (q) {
      const hay = normalize([e.id, e.title, e.summary, e.notes, e.venue].join(" "));
      if (!q.split(/\s+/).every((w) => hay.includes(w))) return false;
    }
    return true;
  });
  const dir = filters.sort === "date-asc" ? 1 : -1;
  list.sort((a, b) => dir * a.startDate.localeCompare(b.startDate) || a.id.localeCompare(b.id));
  return filters.limit ? list.slice(0, filters.limit) : list;
}

/** Les communautés sont attendues avec leur nombre d'événements déjà calculé. */
export function filterCommunities<T extends Community>(communities: T[], filters: CommunityFilters = {}): T[] {
  const q = filters.q ? normalize(filters.q).trim() : "";
  return communities
    .filter((c) => {
      if (filters.domain && normalize(c.domain) !== normalize(filters.domain)) return false;
      if (filters.theme && !(c.themes ?? []).some((t) => normalize(t) === normalize(filters.theme!))) return false;
      if (q && !normalize([c.name, c.domain, c.description, ...(c.themes ?? [])].join(" ")).includes(q)) return false;
      return true;
    })
    .sort((a, b) => b.eventsCount - a.eventsCount || a.name.localeCompare(b.name, "fr"));
}

export function filterDocuments<T extends DocumentRecord>(documents: T[], filters: DocumentFilters = {}): T[] {
  const q = filters.q ? normalize(filters.q).trim() : "";
  return documents
    .filter((d) => {
      if (filters.type && d.type !== filters.type) return false;
      if (filters.eventId && d.eventId !== filters.eventId) return false;
      if (filters.communityId && d.communityId !== filters.communityId) return false;
      if (q && !normalize(`${d.title} ${d.rawText}`).includes(q)) return false;
      return true;
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}
