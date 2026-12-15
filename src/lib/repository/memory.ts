import { getExpiringConventions } from "../alerts";
import { todayIso } from "../dates";
import { createSeedSnapshot, type Snapshot } from "../seed";
import { computeImpact } from "../impact";
import { EVENT_TIME_ERROR, sameDayEndFollowsStart } from "../schedule";
import { communitySchema, conventionInputSchema, conventionPatchSchema, conventionSchema, documentRecordSchema, eventSchema, syncLogSchema } from "../schemas";
import { normalize, slugify } from "../text";
import type { Community, Convention, Event } from "../types";
import type {
  CommunityFilters,
  CommunityInput,
  CommunityPatch,
  ConventionFilters,
  ConventionInput,
  ConventionPatch,
  DashboardStats,
  DocumentFilters,
  DocumentInput,
  DocumentPatch,
  EventFilters,
  EventInput,
  EventPatch,
  Repository,
  SyncLogInput,
} from "./types";

/** Version du jeu de données persisté : tout fichier d'une autre version est ignoré. */
const DATA_VERSION = 3;

export interface MemoryRepositoryOptions {
  /** Fichier JSON de persistance. Absent : données en mémoire uniquement. */
  filePath?: string;
  /** Jeu de données initial (par défaut : la programmation publiée de l'IFT). */
  seed?: () => Snapshot;
  now?: () => Date;
}

type FsModule = typeof import("node:fs");

/**
 * Dépôt en mémoire, persisté dans un fichier JSON (répertoire temporaire du serveur)
 * pour survivre aux rechargements.
 */
export class MemoryRepository implements Repository {
  readonly kind: "memoire" | "postgres" = "memoire";
  private readonly seed: () => Snapshot;
  protected data: Snapshot;
  private readonly filePath?: string;
  private readonly now: () => Date;
  private fs: FsModule | null = null;

  constructor(options: MemoryRepositoryOptions = {}) {
    this.filePath = options.filePath;
    this.now = options.now ?? (() => new Date());
    this.seed = options.seed ?? createSeedSnapshot;
    this.data = this.seed();
  }

  /** Charge l'état persisté s'il existe et s'il est valide ; sinon conserve le jeu initial. */
  async init(): Promise<this> {
    if (!this.filePath) return this;
    this.fs = await import("node:fs");
    try {
      const raw = JSON.parse(this.fs.readFileSync(this.filePath, "utf8")) as Partial<Snapshot> & { version?: number };
      if (raw.version !== DATA_VERSION) throw new Error("version");
      this.data = {
        events: eventSchema.array().parse(raw.events),
        communities: communitySchema.array().parse(raw.communities),
        documents: documentRecordSchema.array().parse(raw.documents),
        syncLogs: syncLogSchema.array().parse(raw.syncLogs),
        conventions: conventionSchema.array().parse(raw.conventions ?? []),
      };
    } catch {
      this.persist();
    }
    return this;
  }

  private persist() {
    if (!this.filePath || !this.fs) return;
    try {
      const tmp = `${this.filePath}.tmp`;
      this.fs.writeFileSync(tmp, JSON.stringify({ version: DATA_VERSION, ...this.data }));
      this.fs.renameSync(tmp, this.filePath);
    } catch (error) {
      console.error("Persistance des données impossible :", error);
    }
  }

  private nowIso() {
    return this.now().toISOString();
  }

  private uniqueSlug(base: string, taken: string[]) {
    const root = slugify(base) || "fiche";
    let slug = root;
    for (let n = 2; taken.includes(slug); n++) slug = `${root}-${n}`;
    return slug;
  }

  /* Événements */

  async listEvents(filters: EventFilters = {}): Promise<Event[]> {
    const q = filters.q ? normalize(filters.q).trim() : "";
    let list = this.data.events.filter((e) => {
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
    list = list.sort((a, b) => dir * a.startDate.localeCompare(b.startDate) || a.id.localeCompare(b.id));
    return structuredClone(filters.limit ? list.slice(0, filters.limit) : list);
  }

  async getEvent(idOrSlug: string) {
    const e = this.data.events.find((x) => x.id === idOrSlug || x.slug === idOrSlug);
    return e ? structuredClone(e) : null;
  }

  private nextEventId(startDate: string) {
    const year = startDate.slice(0, 4);
    const max = this.data.events
      .filter((e) => e.id.startsWith(`EVT-${year}-`))
      .reduce((m, e) => Math.max(m, Number(e.id.slice(9)) || 0), 0);
    return `EVT-${year}-${String(max + 1).padStart(4, "0")}`;
  }

  async createEvent(input: EventInput): Promise<Event> {
    if (!sameDayEndFollowsStart(input)) throw new Error(EVENT_TIME_ERROR);
    const event: Event = eventSchema.parse({
      ...input,
      id: this.nextEventId(input.startDate),
      slug: this.uniqueSlug(input.slug ?? input.title, this.data.events.map((e) => e.slug)),
      report: null,
      notionPageId: null,
      syncedAt: null,
    });
    this.data.events.push(event);
    this.persist();
    return structuredClone(event);
  }

  async updateEvent(id: string, patch: EventPatch) {
    const i = this.data.events.findIndex((e) => e.id === id);
    if (i < 0) return null;
    const merged = eventSchema.parse({ ...this.data.events[i], ...patch, id });
    if (merged.endDate < merged.startDate) throw new Error("La date de fin doit suivre la date de début.");
    if (!sameDayEndFollowsStart(merged)) throw new Error(EVENT_TIME_ERROR);
    if (patch.slug && this.data.events.some((e) => e.slug === patch.slug && e.id !== id))
      throw new Error("Cet identifiant d'URL est déjà utilisé.");
    this.data.events[i] = merged;
    this.persist();
    return structuredClone(merged);
  }

  async deleteEvent(id: string) {
    const before = this.data.events.length;
    this.data.events = this.data.events.filter((e) => e.id !== id);
    if (this.data.events.length === before) return false;
    this.data.documents = this.data.documents.map((d) => (d.eventId === id ? { ...d, eventId: undefined } : d));
    this.persist();
    return true;
  }

  /* Communautés */

  private withCounts(c: Community): Community {
    return { ...c, eventsCount: this.data.events.filter((e) => e.communityIds.includes(c.id)).length };
  }

  async listCommunities(filters: CommunityFilters = {}) {
    const q = filters.q ? normalize(filters.q).trim() : "";
    const list = this.data.communities
      .filter((c) => {
        if (filters.domain && normalize(c.domain) !== normalize(filters.domain)) return false;
        if (q && !normalize([c.name, c.domain, c.description].join(" ")).includes(q)) return false;
        return true;
      })
      .map((c) => this.withCounts(c))
      .sort((a, b) => b.eventsCount - a.eventsCount || a.name.localeCompare(b.name, "fr"));
    return structuredClone(list);
  }

  async getCommunity(idOrSlug: string) {
    const c = this.data.communities.find((x) => x.id === idOrSlug || x.slug === idOrSlug);
    return c ? structuredClone(this.withCounts(c)) : null;
  }

  async createCommunity(input: CommunityInput) {
    const slug = this.uniqueSlug(input.slug ?? input.name, this.data.communities.map((c) => c.slug));
    let id = `com-${slug}`;
    while (this.data.communities.some((c) => c.id === id)) id = `${id}-n`;
    const community = communitySchema.parse({ ...input, id, slug, eventsCount: 0, notionPageId: null });
    this.data.communities.push(community);
    this.persist();
    return structuredClone(community);
  }

  async updateCommunity(id: string, patch: CommunityPatch) {
    const i = this.data.communities.findIndex((c) => c.id === id);
    if (i < 0) return null;
    const merged = communitySchema.parse({ ...this.data.communities[i], ...patch, id });
    this.data.communities[i] = merged;
    this.persist();
    return structuredClone(this.withCounts(merged));
  }

  async deleteCommunity(id: string) {
    const before = this.data.communities.length;
    this.data.communities = this.data.communities.filter((c) => c.id !== id);
    if (this.data.communities.length === before) return false;
    this.data.events = this.data.events.map((e) => ({ ...e, communityIds: e.communityIds.filter((x) => x !== id) }));
    this.data.documents = this.data.documents.map((d) => (d.communityId === id ? { ...d, communityId: undefined } : d));
    this.data.conventions = this.data.conventions.filter((c) => c.communityId !== id);
    this.persist();
    return true;
  }

  /* Conventions */

  async listConventions(filters: ConventionFilters = {}) {
    const list = this.data.conventions
      .filter((c) => (!filters.status || c.status === filters.status) && (!filters.communityId || c.communityId === filters.communityId))
      .sort((a, b) => (a.endDate ?? "9999").localeCompare(b.endDate ?? "9999") || b.createdAt.localeCompare(a.createdAt));
    return structuredClone(list);
  }

  async getConvention(id: string) {
    const c = this.data.conventions.find((x) => x.id === id);
    return c ? structuredClone(c) : null;
  }

  async createConvention(input: ConventionInput): Promise<Convention> {
    const data = conventionInputSchema.parse(input);
    if (!this.data.communities.some((c) => c.id === data.communityId)) throw new Error("Communauté partenaire introuvable.");
    const createdAt = this.nowIso();
    const year = createdAt.slice(0, 4);
    const max = this.data.conventions
      .filter((c) => c.id.startsWith(`CONV-${year}-`))
      .reduce((m, c) => Math.max(m, Number(c.id.slice(10)) || 0), 0);
    const convention = conventionSchema.parse({ ...data, id: `CONV-${year}-${String(max + 1).padStart(3, "0")}`, createdAt });
    this.data.conventions.push(convention);
    this.persist();
    return structuredClone(convention);
  }

  async updateConvention(id: string, patch: ConventionPatch) {
    const i = this.data.conventions.findIndex((c) => c.id === id);
    if (i < 0) return null;
    const merged = conventionSchema.parse({ ...this.data.conventions[i], ...conventionPatchSchema.parse(patch), id });
    if (merged.signedAt && merged.endDate && merged.endDate < merged.signedAt) throw new Error("L'échéance doit suivre la date de signature.");
    if (!this.data.communities.some((c) => c.id === merged.communityId)) throw new Error("Communauté partenaire introuvable.");
    this.data.conventions[i] = merged;
    this.persist();
    return structuredClone(merged);
  }

  async deleteConvention(id: string) {
    const before = this.data.conventions.length;
    this.data.conventions = this.data.conventions.filter((c) => c.id !== id);
    if (before === this.data.conventions.length) return false;
    this.persist();
    return true;
  }

  /* Documents */

  async listDocuments(filters: DocumentFilters = {}) {
    const q = filters.q ? normalize(filters.q).trim() : "";
    const list = this.data.documents
      .filter((d) => {
        if (filters.type && d.type !== filters.type) return false;
        if (filters.eventId && d.eventId !== filters.eventId) return false;
        if (filters.communityId && d.communityId !== filters.communityId) return false;
        if (q && !normalize(`${d.title} ${d.rawText}`).includes(q)) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
    return structuredClone(list);
  }

  async getDocument(id: string) {
    const d = this.data.documents.find((x) => x.id === id);
    return d ? structuredClone(d) : null;
  }

  async createDocument(input: DocumentInput) {
    const year = input.date.slice(0, 4);
    const max = this.data.documents
      .filter((d) => d.id.startsWith(`DOC-${year}-`))
      .reduce((m, d) => Math.max(m, Number(d.id.slice(9)) || 0), 0);
    const doc = documentRecordSchema.parse({ ...input, id: `DOC-${year}-${String(max + 1).padStart(3, "0")}` });
    this.data.documents.push(doc);
    this.persist();
    return structuredClone(doc);
  }

  async updateDocument(id: string, patch: DocumentPatch) {
    const i = this.data.documents.findIndex((d) => d.id === id);
    if (i < 0) return null;
    const merged = documentRecordSchema.parse({ ...this.data.documents[i], ...patch, id });
    // Rattachement vide = document général (détaché de l'événement ou de la communauté).
    if (!merged.eventId) delete merged.eventId;
    if (!merged.communityId) delete merged.communityId;
    this.data.documents[i] = merged;
    this.persist();
    return structuredClone(merged);
  }

  async deleteDocument(id: string) {
    const before = this.data.documents.length;
    this.data.documents = this.data.documents.filter((d) => d.id !== id);
    if (before === this.data.documents.length) return false;
    this.persist();
    return true;
  }

  /* Journal de synchronisation */

  async listSyncLogs(limit = 50) {
    return structuredClone(
      [...this.data.syncLogs].sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, limit),
    );
  }

  async addSyncLog(input: SyncLogInput) {
    const max = this.data.syncLogs.reduce((m, l) => Math.max(m, Number(l.id.slice(5)) || 0), 0);
    const log = syncLogSchema.parse({
      ...input,
      id: `SYNC-${String(max + 1).padStart(4, "0")}`,
      timestamp: input.timestamp ?? this.nowIso(),
    });
    this.data.syncLogs.push(log);
    this.persist();
    return structuredClone(log);
  }

  /* Indicateurs */

  async getConventionAlerts(options: { today?: string; withinDays?: number } = {}) {
    return getExpiringConventions(this.data.conventions, this.data.communities, {
      today: options.today ?? todayIso(this.now()),
      withinDays: options.withinDays,
    });
  }

  async getStats(today = todayIso(this.now())): Promise<DashboardStats> {
    const impact = computeImpact(this.data.events, this.data.communities, this.data.documents);
    const events = this.data.events.filter((e) => e.status !== "a-valider");
    return {
      communitiesTotal: this.data.communities.length,
      eventsTotal: impact.eventsCount,
      eventsPast: events.filter((e) => e.endDate < today).length,
      eventsUpcoming: events.filter((e) => e.endDate >= today && e.status !== "annule").length,
      eventsToValidate: impact.eventsToValidate,
      conventionsTotal: this.data.conventions.length,
      conventionsSigned: this.data.conventions.filter((c) => c.status === "signee").length,
      conventionAlerts: (await this.getConventionAlerts({ today })).length,
      reportsTotal: impact.reportsCount,
      documentsTotal: impact.documentsCount,
      eventsDocumented: impact.documentedCount,
      documentedRate: impact.documentedRate,
      attendeesTotal: impact.attendeesTotal,
      eventsWithAttendance: impact.eventsWithAttendance,
    };
  }

  async reset() {
    this.data = this.seed();
    this.persist();
  }

  /** Copie de l'état courant (utilisée par le dépôt Postgres pour calculer les écritures). */
  exportSnapshot(): Snapshot {
    return structuredClone(this.data);
  }

  /** Remplace tout l'état courant. */
  replaceSnapshot(snapshot: Snapshot) {
    this.data = structuredClone(snapshot);
    this.persist();
  }
}
