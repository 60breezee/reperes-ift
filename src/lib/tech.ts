import type { Community, Event } from "./types";

/**
 * Communautés tech : domaine numérique, design, données, intelligence artificielle, développement.
 * « Culture » ou « Enseignement supérieur » ne sont pas des communautés tech, même partenaires.
 */
const TECH_DOMAIN = /num[ée]rique|design|tech|donn[ée]es|data|intelligence artificielle|\bia\b|no-?code|informatique|d[ée]veloppe|logiciel|cyber|robotique/i;

export function isTechCommunity(c: Pick<Community, "domain">): boolean {
  return TECH_DOMAIN.test(c.domain);
}

export function techCommunityIds(communities: Community[]): Set<string> {
  return new Set(communities.filter(isTechCommunity).map((c) => c.id));
}

/** Événement tech : catégorie « Numérique », ou porté par au moins une communauté tech. */
export function isTechEvent(e: Pick<Event, "category" | "communityIds">, techIds: Set<string>): boolean {
  return e.category === "numerique" || e.communityIds.some((id) => techIds.has(id));
}

/** Tri stable : événements tech d'abord, l'ordre d'origine (chronologique) est conservé dans chaque groupe. */
export function techFirst<T extends Pick<Event, "category" | "communityIds">>(list: T[], techIds: Set<string>): T[] {
  return [...list.filter((e) => isTechEvent(e, techIds)), ...list.filter((e) => !isTechEvent(e, techIds))];
}
