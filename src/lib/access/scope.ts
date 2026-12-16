import type { ConventionAlert } from "../alerts";
import { todayIso } from "../dates";
import { filterCommunities, filterDocuments, filterEvents } from "../repository/filters";
import type { CommunityFilters, ConventionFilters, DocumentFilters, EventFilters, Repository } from "../repository/types";
import { computeStats } from "../stats";
import type { Community, Convention, DocumentRecord, Event, SyncLog } from "../types";
import {
  communityAccess,
  documentAccess,
  eventAccess,
  isAdmin,
  projectCommunity,
  projectEvent,
  projectStats,
  type Access,
  type ScopedEvent,
  type ScopedStats,
} from "./policy";
import type { Actor } from "./roles";

export type Lookup<T> = { status: "ok"; value: T; access: Access } | { status: "not_found" } | { status: "forbidden" };

const visible = (access: Access) => access !== "forbidden" && access !== "hidden";

/**
 * Lecture des données limitée au périmètre d'un rôle. Les pages, les routes API, les exports et
 * l'assistant IA lisent tous à travers cette classe : ce qu'elle ne renvoie pas n'atteint ni une
 * réponse HTTP, ni un modèle de langage.
 *
 * Les filtres sont appliqués après la projection : une recherche plein texte ne peut donc pas
 * sonder un champ que le demandeur n'a pas le droit de lire.
 */
export class ScopedData {
  private loaded: Promise<{ events: Event[]; communities: Community[]; documents: DocumentRecord[] }> | null = null;

  constructor(
    private readonly repo: Repository,
    readonly actor: Actor,
  ) {}

  get kind() {
    return this.repo.kind;
  }

  private load() {
    this.loaded ??= Promise.all([this.repo.listEvents(), this.repo.listCommunities(), this.repo.listDocuments()]).then(([events, communities, documents]) => ({
      events,
      communities,
      documents,
    }));
    return this.loaded;
  }

  /* Événements */

  private async scopedEvents(): Promise<ScopedEvent[]> {
    const { events } = await this.load();
    return events.flatMap((event) => {
      const access = eventAccess(this.actor, event);
      return visible(access) ? [projectEvent(event, access)] : [];
    });
  }

  async listEvents(filters?: EventFilters): Promise<ScopedEvent[]> {
    return filterEvents(await this.scopedEvents(), filters);
  }

  async findEvent(idOrSlug: string): Promise<Lookup<ScopedEvent>> {
    const { events } = await this.load();
    const event = events.find((e) => e.id === idOrSlug || e.slug === idOrSlug);
    if (!event) return { status: "not_found" };
    const access = eventAccess(this.actor, event);
    if (access === "hidden") return { status: "not_found" };
    if (access === "forbidden") return { status: "forbidden" };
    return { status: "ok", value: projectEvent(event, access), access };
  }

  /* Communautés */

  private async scopedCommunities(): Promise<Community[]> {
    const [{ communities }, events] = await Promise.all([this.load(), this.scopedEvents()]);
    return communities.flatMap((community) => {
      const access = communityAccess(this.actor, community);
      if (!visible(access)) return [];
      // Le compteur ne reflète que les événements visibles par le demandeur.
      return [projectCommunity(community, access, events.filter((e) => e.communityIds.includes(community.id)).length)];
    });
  }

  async listCommunities(filters?: CommunityFilters): Promise<Community[]> {
    return filterCommunities(await this.scopedCommunities(), filters);
  }

  async findCommunity(idOrSlug: string): Promise<Lookup<Community>> {
    const { communities } = await this.load();
    const community = communities.find((c) => c.id === idOrSlug || c.slug === idOrSlug);
    if (!community) return { status: "not_found" };
    const access = communityAccess(this.actor, community);
    if (!visible(access)) return { status: "forbidden" };
    const scoped = (await this.scopedCommunities()).find((c) => c.id === community.id);
    return scoped ? { status: "ok", value: scoped, access } : { status: "forbidden" };
  }

  /* Documents */

  private async documentAccessOf(doc: DocumentRecord): Promise<Access> {
    const { events } = await this.load();
    const event = doc.eventId ? events.find((e) => e.id === doc.eventId) : undefined;
    return documentAccess(this.actor, doc, event?.communityIds ?? []);
  }

  private async scopedDocuments(): Promise<DocumentRecord[]> {
    const { documents } = await this.load();
    const out: DocumentRecord[] = [];
    for (const doc of documents) if (visible(await this.documentAccessOf(doc))) out.push(doc);
    return out;
  }

  async listDocuments(filters?: DocumentFilters): Promise<DocumentRecord[]> {
    return filterDocuments(await this.scopedDocuments(), filters);
  }

  async findDocument(id: string): Promise<Lookup<DocumentRecord>> {
    const { documents } = await this.load();
    const doc = documents.find((d) => d.id === id);
    // Pour un visiteur, un document absent et un document non public reçoivent la même réponse.
    if (!doc) return this.actor.role === "PUBLIC" ? { status: "forbidden" } : { status: "not_found" };
    const access = await this.documentAccessOf(doc);
    return visible(access) ? { status: "ok", value: doc, access } : { status: "forbidden" };
  }

  /* Conventions : administration seule */

  async listConventions(filters?: ConventionFilters): Promise<Convention[]> {
    return isAdmin(this.actor) ? this.repo.listConventions(filters) : [];
  }

  async getConventionAlerts(options?: { today?: string; withinDays?: number }): Promise<ConventionAlert[]> {
    return isAdmin(this.actor) ? this.repo.getConventionAlerts(options) : [];
  }

  async listSyncLogs(limit?: number): Promise<SyncLog[]> {
    return isAdmin(this.actor) ? this.repo.listSyncLogs(limit) : [];
  }

  /* Indicateurs */

  async getStats(today: string = todayIso()): Promise<ScopedStats> {
    const [events, communities, documents, conventions, alerts] = await Promise.all([
      this.scopedEvents(),
      this.scopedCommunities(),
      this.scopedDocuments(),
      this.listConventions(),
      this.getConventionAlerts({ today }),
    ]);
    return projectStats(this.actor, computeStats({ events, communities, documents, conventions, alerts }, today));
  }
}
