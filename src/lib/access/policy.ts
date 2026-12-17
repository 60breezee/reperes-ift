import type { DashboardStats } from "../repository/types";
import type { Community, DocumentRecord, DocumentVisibility, Event, EventStatus, Speaker } from "../types";
import type { Actor, Role } from "./roles";

/**
 * Politique d'accès : seul endroit où sont décidés les droits de chaque rôle.
 * Les pages comme les routes API passent par ces fonctions ; aucune règle n'est réécrite ailleurs.
 */

const ADMIN: readonly Role[] = ["ADMIN_IFT"];
const ACCOUNTS: readonly Role[] = ["ADMIN_IFT", "COMMUNITY_MANAGER"];
const EVERYONE: readonly Role[] = ["ADMIN_IFT", "COMMUNITY_MANAGER", "PUBLIC"];

export const PERMISSIONS = {
  "dashboard:read": ACCOUNTS,
  "events:read": EVERYONE,
  "events:create": ACCOUNTS,
  "events:update": ACCOUNTS,
  "events:delete": ADMIN,
  "communities:read": EVERYONE,
  "communities:write": ADMIN,
  "conventions:read": ADMIN,
  "conventions:write": ADMIN,
  "documents:read": EVERYONE,
  "documents:create": ACCOUNTS,
  "documents:update": ADMIN,
  "documents:delete": ADMIN,
  "stats:read": EVERYONE,
  "export:impact": EVERYONE,
  "ai:ask": EVERYONE,
  "ai:bilan": ADMIN,
  "ai:extract": ACCOUNTS,
  "notion:manage": ADMIN,
  "users:manage": ADMIN,
  "audit:read": ADMIN,
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(actor: Pick<Actor, "role">, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly Role[]).includes(actor.role);
}

export const isAdmin = (actor: Pick<Actor, "role">) => actor.role === "ADMIN_IFT";
export const isManager = (actor: Pick<Actor, "role">) => actor.role === "COMMUNITY_MANAGER";

/* Communautés */

export function managesCommunity(actor: Pick<Actor, "role" | "communityIds">, communityId: string): boolean {
  return isManager(actor) && actor.communityIds.includes(communityId);
}

export type Access = "full" | "manager" | "public" | "forbidden" | "hidden";

/**
 * « forbidden » : la fiche existe mais reste hors du périmètre du compte (réponse 403).
 * « hidden » : la fiche n'est pas publiée, un visiteur ne doit pas en connaître l'existence (réponse 404).
 */
export function communityAccess(actor: Pick<Actor, "role" | "communityIds">, community: Pick<Community, "id">): Access {
  if (isAdmin(actor)) return "full";
  if (isManager(actor)) return managesCommunity(actor, community.id) ? "manager" : "forbidden";
  return "public";
}

/**
 * Fiche communauté selon le niveau d'accès. Un visiteur ne reçoit que la présentation publique,
 * validée par l'administration : jamais le référent, ses coordonnées, l'effectif ni le suivi du partenariat.
 */
export function projectCommunity(community: Community, access: Access, eventsCount = community.eventsCount): Community {
  if (access === "full") return community;
  if (access === "manager") return { ...community, eventsCount, notionPageId: null };
  return {
    id: community.id,
    slug: community.slug,
    name: community.name,
    domain: community.domain,
    description: community.description,
    eventsCount,
    notionPageId: null,
    website: community.website ?? null,
    themes: community.themes ?? null,
    publicEmail: community.publicEmail ?? null,
    links: community.links ?? null,
    highlights: community.highlights ?? null,
    // Le partenariat n'est mentionné publiquement que s'il est officiellement validé.
    iftPartner: community.iftPartner === true,
  };
}

/* Événements */

/** Statuts visibles par un visiteur : une fiche en préparation n'est pas une information publique. */
export const PUBLIC_EVENT_STATUSES: readonly EventStatus[] = ["planifie", "confirme", "termine", "annule"];
/** Statuts qu'un responsable de communauté peut donner à une fiche : la publication revient à l'administration. */
export const MANAGER_EVENT_STATUSES: readonly EventStatus[] = ["brouillon", "a-valider"];

export function managesEvent(actor: Pick<Actor, "role" | "communityIds">, event: Pick<Event, "communityIds">): boolean {
  return isManager(actor) && event.communityIds.some((id) => actor.communityIds.includes(id));
}

export function eventAccess(actor: Pick<Actor, "role" | "communityIds">, event: Pick<Event, "communityIds" | "status">): Access {
  if (isAdmin(actor)) return "full";
  if (isManager(actor)) return managesEvent(actor, event) ? "manager" : "forbidden";
  return PUBLIC_EVENT_STATUSES.includes(event.status) ? "public" : "hidden";
}

export type ScopedEvent = Event & { participantsCount?: number };

/** Intervenants publiables : ceux qui ont donné leur accord explicite, réduits à leur nom et à leur fonction. */
export function publishedSpeakers(event: Pick<Event, "speakers">): Speaker[] {
  return (event.speakers ?? []).filter((s) => s.consent === true).map((s) => ({ name: s.name, role: s.role ?? null, consent: true }));
}

/** Trace d'audit d'une liste d'intervenants : des effectifs, jamais de noms. */
export function speakersDetail(speakers: Speaker[] | null | undefined): { intervenants: number; accordPublication: number } {
  const list = speakers ?? [];
  return { intervenants: list.length, accordPublication: list.filter((s) => s.consent === true).length };
}

/**
 * Fiche événement selon le niveau d'accès.
 * - Visiteur : informations de programmation uniquement (ni notes internes, ni budget, ni bilan, ni liste nominative) ;
 *   un intervenant n'y figure que s'il a consenti à la publication de son nom.
 * - Responsable : fiche de travail de ses événements, sans budget ni liste nominative (seul l'effectif est conservé).
 */
export function projectEvent(event: Event, access: Access): ScopedEvent {
  if (access === "full") return event;
  const participantsCount = event.participants?.length;
  const counted = participantsCount === undefined ? {} : { participantsCount };
  if (access === "manager") return { ...event, ...counted, participants: null, budget: null, notionPageId: null, syncedAt: null };
  return {
    id: event.id,
    slug: event.slug,
    title: event.title,
    category: event.category,
    startDate: event.startDate,
    endDate: event.endDate,
    startTime: event.startTime ?? null,
    endTime: event.endTime ?? null,
    space: event.space,
    venue: event.venue,
    status: event.status,
    expectedAttendees: event.expectedAttendees ?? null,
    actualAttendees: event.actualAttendees ?? null,
    ...counted,
    speakers: publishedSpeakers(event),
    practicalInfo: event.practicalInfo ?? null,
    infoUrl: event.infoUrl ?? null,
    poster: event.poster ?? null,
    summary: event.summary,
    notes: "",
    report: null,
    communityIds: event.communityIds,
    notionPageId: null,
    syncedAt: null,
  };
}

/** Champs d'une fiche événement qu'un responsable de communauté peut renseigner. */
export const MANAGER_EVENT_FIELDS = [
  "title",
  "category",
  "startDate",
  "endDate",
  "startTime",
  "endTime",
  "space",
  "venue",
  "status",
  "expectedAttendees",
  "actualAttendees",
  "impactNote",
  "speakers",
  "practicalInfo",
  "infoUrl",
  "poster",
  "summary",
  "notes",
  "communityIds",
] as const;

const MANAGER_FIELD_SET = new Set<string>(MANAGER_EVENT_FIELDS);

function reservedField(input: Record<string, unknown>): string | null {
  for (const [key, value] of Object.entries(input)) {
    if (MANAGER_FIELD_SET.has(key)) continue;
    // Un champ réservé laissé vide par le formulaire n'est pas une tentative de modification.
    if (value === null || value === undefined || value === "") continue;
    return key;
  }
  return null;
}

/** Retire les champs réservés à l'administration d'une saisie de responsable. */
export function managerEventFields<T extends Record<string, unknown>>(input: T): Partial<T> {
  return Object.fromEntries(Object.entries(input).filter(([key]) => MANAGER_FIELD_SET.has(key))) as Partial<T>;
}

const RESERVED = "Ce champ est réservé à l'administration de l'IFT.";

/** Renvoie le motif de refus d'une création d'événement par un responsable, ou null si elle est permise. */
export function managerEventCreateIssue(actor: Pick<Actor, "role" | "communityIds">, input: Record<string, unknown> & { communityIds: string[]; status: EventStatus }): string | null {
  if (reservedField(input)) return RESERVED;
  if (!input.communityIds.length) return "Rattachez l'événement à l'une de vos communautés.";
  if (!input.communityIds.every((id) => actor.communityIds.includes(id))) return "Vous ne pouvez rattacher un événement qu'à vos propres communautés.";
  if (!MANAGER_EVENT_STATUSES.includes(input.status)) return "Une fiche créée par un responsable reste « Brouillon » ou « À valider » : la publication revient à l'administration de l'IFT.";
  return null;
}

/** Renvoie le motif de refus d'une modification d'événement par un responsable, ou null si elle est permise. */
export function managerEventUpdateIssue(
  actor: Pick<Actor, "role" | "communityIds">,
  current: Pick<Event, "communityIds" | "status">,
  patch: Record<string, unknown> & { communityIds?: string[]; status?: EventStatus },
): string | null {
  if (!managesEvent(actor, current)) return "Cet événement n'est pas rattaché à l'une de vos communautés.";
  if (reservedField(patch)) return RESERVED;
  if (patch.status !== undefined && patch.status !== current.status) {
    if (!MANAGER_EVENT_STATUSES.includes(current.status) || !MANAGER_EVENT_STATUSES.includes(patch.status)) {
      return "Le statut de publication d'un événement est fixé par l'administration de l'IFT.";
    }
  }
  if (patch.communityIds) {
    const before = new Set(current.communityIds);
    const after = new Set(patch.communityIds);
    const changed = [...patch.communityIds.filter((id) => !before.has(id)), ...current.communityIds.filter((id) => !after.has(id))];
    if (!changed.every((id) => actor.communityIds.includes(id))) return "Vous ne pouvez modifier que le rattachement à vos propres communautés.";
    if (!patch.communityIds.some((id) => actor.communityIds.includes(id))) return "L'événement doit rester rattaché à l'une de vos communautés.";
  }
  return null;
}

/* Documents */

/** Niveau de diffusion effectif : une convention est toujours confidentielle, quel que soit le champ enregistré. */
export function documentVisibility(doc: Pick<DocumentRecord, "type" | "visibility">): DocumentVisibility {
  if (doc.type === "convention") return "confidentiel";
  return doc.visibility ?? "interne";
}

export const isConfidentialDocument = (doc: Pick<DocumentRecord, "type" | "visibility">) => documentVisibility(doc) === "confidentiel";

/**
 * Accès à un document. `eventCommunityIds` donne les communautés de l'événement auquel il est rattaché.
 * Un visiteur ne lit que les documents explicitement publics ; un responsable, les documents non
 * confidentiels de ses communautés ; l'administration, tout.
 */
export function documentAccess(
  actor: Pick<Actor, "role" | "communityIds">,
  doc: Pick<DocumentRecord, "type" | "visibility" | "communityId">,
  eventCommunityIds: readonly string[] = [],
): Access {
  if (isAdmin(actor)) return "full";
  const visibility = documentVisibility(doc);
  if (isManager(actor)) {
    if (visibility === "confidentiel") return "forbidden";
    const linked = [...(doc.communityId ? [doc.communityId] : []), ...eventCommunityIds];
    return linked.some((id) => actor.communityIds.includes(id)) ? "manager" : "forbidden";
  }
  return visibility === "public" ? "public" : "forbidden";
}

/* Indicateurs */

export type ScopedStats = Pick<DashboardStats, "communitiesTotal" | "eventsTotal" | "eventsPast" | "eventsUpcoming" | "attendeesTotal" | "eventsWithAttendance"> &
  Partial<DashboardStats>;

const CONVENTION_STATS = ["conventionsTotal", "conventionsSigned", "conventionAlerts"] as const satisfies readonly (keyof DashboardStats)[];

/** Indicateurs diffusables au rôle : aucun chiffre de convention hors administration, aucun suivi interne pour un visiteur. */
export function projectStats(actor: Pick<Actor, "role">, stats: DashboardStats): ScopedStats {
  if (isAdmin(actor)) return stats;
  if (isManager(actor)) {
    const rest: Partial<DashboardStats> = { ...stats };
    for (const key of CONVENTION_STATS) delete rest[key];
    return rest as ScopedStats;
  }
  return {
    communitiesTotal: stats.communitiesTotal,
    eventsTotal: stats.eventsTotal,
    eventsPast: stats.eventsPast,
    eventsUpcoming: stats.eventsUpcoming,
    attendeesTotal: stats.attendeesTotal,
    eventsWithAttendance: stats.eventsWithAttendance,
  };
}
