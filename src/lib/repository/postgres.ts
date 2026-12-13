import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { createSeedSnapshot, type Snapshot } from "../seed";
import { communitySchema, conventionSchema, documentRecordSchema, eventSchema, syncLogSchema } from "../schemas";
import { MemoryRepository } from "./memory";
import type { Repository } from "./types";

/**
 * Dépôt durable sur Postgres (Neon). Chaque fiche est une ligne JSON identifiée par
 * (espace de noms, collection, identifiant). Les règles métier restent celles du dépôt
 * en mémoire : on charge l'état, on applique l'opération, puis on écrit uniquement
 * les fiches créées, modifiées ou supprimées.
 */

type Sql = NeonQueryFunction<false, false>;
type Kind = keyof Snapshot;
const KINDS: Kind[] = ["events", "communities", "documents", "syncLogs", "conventions"];
/** Version du schéma de données ; le jeu initial n'est inséré qu'une fois par espace de noms. */
export const PG_DATA_VERSION = 1;

const SCHEMAS = {
  events: eventSchema,
  communities: communitySchema,
  documents: documentRecordSchema,
  syncLogs: syncLogSchema,
  conventions: conventionSchema,
} as const;

type Row = { kind: Kind; id: string; data: unknown };

const globalForPg = globalThis as unknown as { __reperesPgReady?: Map<string, Promise<void>> };

export function createSql(url: string): Sql {
  return neon(url);
}

async function ensureSchema(sql: Sql) {
  await sql`create table if not exists reperes_records (
    ns text not null,
    kind text not null,
    id text not null,
    data jsonb not null,
    updated_at timestamptz not null default now(),
    primary key (ns, kind, id)
  )`;
  await sql`create table if not exists reperes_meta (
    ns text primary key,
    data_version int not null,
    seeded_at timestamptz not null default now()
  )`;
}

function snapshotRows(snapshot: Snapshot): Row[] {
  return KINDS.flatMap((kind) => (snapshot[kind] as { id: string }[]).map((item) => ({ kind, id: item.id, data: item })));
}

/** Crée les tables puis insère le jeu initial une seule fois (idempotent, sans écraser l'existant). */
export async function ensureSeeded(sql: Sql, ns: string, seed: () => Snapshot = createSeedSnapshot): Promise<{ seeded: boolean }> {
  await ensureSchema(sql);
  const meta = (await sql`select data_version from reperes_meta where ns = ${ns}`) as { data_version: number }[];
  if (meta.length) return { seeded: false };
  const rows = JSON.stringify(snapshotRows(seed()));
  await sql.transaction([
    sql`insert into reperes_records (ns, kind, id, data)
      select ${ns}, r->>'kind', r->>'id', r->'data' from jsonb_array_elements(${rows}::jsonb) r
      on conflict (ns, kind, id) do nothing`,
    sql`insert into reperes_meta (ns, data_version) values (${ns}, ${PG_DATA_VERSION}) on conflict (ns) do nothing`,
  ]);
  return { seeded: true };
}

function ready(sql: Sql, ns: string, seed: () => Snapshot) {
  globalForPg.__reperesPgReady ??= new Map();
  let p = globalForPg.__reperesPgReady.get(ns);
  if (!p) {
    p = ensureSeeded(sql, ns, seed).then(() => undefined);
    p.catch(() => globalForPg.__reperesPgReady?.delete(ns));
    globalForPg.__reperesPgReady.set(ns, p);
  }
  return p;
}

export async function loadSnapshot(sql: Sql, ns: string): Promise<Snapshot> {
  const rows = (await sql`select kind, id, data from reperes_records where ns = ${ns}`) as Row[];
  const snapshot: Snapshot = { events: [], communities: [], documents: [], syncLogs: [], conventions: [] };
  for (const row of rows) {
    if (!KINDS.includes(row.kind)) continue;
    const parsed = SCHEMAS[row.kind].safeParse(row.data);
    if (parsed.success) (snapshot[row.kind] as unknown[]).push(parsed.data);
    else console.error(`Fiche ignorée (${row.kind} ${row.id}) : format invalide.`);
  }
  return snapshot;
}

/** Écrit la différence entre deux états : fiches nouvelles ou modifiées, puis fiches supprimées. */
export async function writeDiff(sql: Sql, ns: string, before: Snapshot, after: Snapshot) {
  const upserts: Row[] = [];
  const deletes: { kind: Kind; id: string }[] = [];
  for (const kind of KINDS) {
    const old = new Map((before[kind] as { id: string }[]).map((x) => [x.id, JSON.stringify(x)]));
    const next = new Map((after[kind] as { id: string }[]).map((x) => [x.id, x]));
    for (const [id, item] of next) if (old.get(id) !== JSON.stringify(item)) upserts.push({ kind, id, data: item });
    for (const id of old.keys()) if (!next.has(id)) deletes.push({ kind, id });
  }
  const queries = [];
  if (upserts.length) {
    queries.push(sql`insert into reperes_records (ns, kind, id, data)
      select ${ns}, r->>'kind', r->>'id', r->'data' from jsonb_array_elements(${JSON.stringify(upserts)}::jsonb) r
      on conflict (ns, kind, id) do update set data = excluded.data, updated_at = now()`);
  }
  for (const d of deletes) queries.push(sql`delete from reperes_records where ns = ${ns} and kind = ${d.kind} and id = ${d.id}`);
  if (queries.length) await sql.transaction(queries);
  return { upserts: upserts.length, deletes: deletes.length };
}

/** Supprime tout un espace de noms (utilisé par les tests sur un espace dédié). */
export async function dropNamespace(sql: Sql, ns: string) {
  await sql.transaction([sql`delete from reperes_records where ns = ${ns}`, sql`delete from reperes_meta where ns = ${ns}`]);
  globalForPg.__reperesPgReady?.delete(ns);
}

export class PostgresRepository implements Repository {
  readonly kind = "postgres" as const;
  private cached: Promise<Snapshot> | null = null;

  constructor(
    private readonly sql: Sql,
    private readonly ns: string,
    private readonly seed: () => Snapshot = createSeedSnapshot,
    private readonly now: () => Date = () => new Date(),
  ) {}

  private async fresh() {
    await ready(this.sql, this.ns, this.seed);
    return loadSnapshot(this.sql, this.ns);
  }

  private memory(snapshot: Snapshot) {
    return new MemoryRepository({ seed: () => structuredClone(snapshot), now: this.now });
  }

  /** Lecture : un seul chargement par instance (une instance par requête). */
  private async read<T>(fn: (m: MemoryRepository) => Promise<T>): Promise<T> {
    this.cached ??= this.fresh();
    try {
      return await fn(this.memory(await this.cached));
    } catch (error) {
      this.cached = null;
      throw error;
    }
  }

  /** Écriture : état relu juste avant, opération appliquée, différence écrite en une transaction. */
  private async write<T>(fn: (m: MemoryRepository) => Promise<T>): Promise<T> {
    const before = await this.fresh();
    const mem = this.memory(before);
    const result = await fn(mem);
    const after = mem.exportSnapshot();
    await writeDiff(this.sql, this.ns, before, after);
    this.cached = Promise.resolve(after);
    return result;
  }

  listEvents: Repository["listEvents"] = (f) => this.read((m) => m.listEvents(f));
  getEvent: Repository["getEvent"] = (id) => this.read((m) => m.getEvent(id));
  createEvent: Repository["createEvent"] = (i) => this.write((m) => m.createEvent(i));
  updateEvent: Repository["updateEvent"] = (id, p) => this.write((m) => m.updateEvent(id, p));
  deleteEvent: Repository["deleteEvent"] = (id) => this.write((m) => m.deleteEvent(id));

  listCommunities: Repository["listCommunities"] = (f) => this.read((m) => m.listCommunities(f));
  getCommunity: Repository["getCommunity"] = (id) => this.read((m) => m.getCommunity(id));
  createCommunity: Repository["createCommunity"] = (i) => this.write((m) => m.createCommunity(i));
  updateCommunity: Repository["updateCommunity"] = (id, p) => this.write((m) => m.updateCommunity(id, p));
  deleteCommunity: Repository["deleteCommunity"] = (id) => this.write((m) => m.deleteCommunity(id));

  listDocuments: Repository["listDocuments"] = (f) => this.read((m) => m.listDocuments(f));
  getDocument: Repository["getDocument"] = (id) => this.read((m) => m.getDocument(id));
  createDocument: Repository["createDocument"] = (i) => this.write((m) => m.createDocument(i));
  updateDocument: Repository["updateDocument"] = (id, p) => this.write((m) => m.updateDocument(id, p));
  deleteDocument: Repository["deleteDocument"] = (id) => this.write((m) => m.deleteDocument(id));

  listConventions: Repository["listConventions"] = (f) => this.read((m) => m.listConventions(f));
  getConvention: Repository["getConvention"] = (id) => this.read((m) => m.getConvention(id));
  createConvention: Repository["createConvention"] = (i) => this.write((m) => m.createConvention(i));
  updateConvention: Repository["updateConvention"] = (id, p) => this.write((m) => m.updateConvention(id, p));
  deleteConvention: Repository["deleteConvention"] = (id) => this.write((m) => m.deleteConvention(id));

  listSyncLogs: Repository["listSyncLogs"] = (l) => this.read((m) => m.listSyncLogs(l));
  addSyncLog: Repository["addSyncLog"] = (i) => this.write((m) => m.addSyncLog(i));

  getConventionAlerts: Repository["getConventionAlerts"] = (o) => this.read((m) => m.getConventionAlerts(o));
  getStats: Repository["getStats"] = (t) => this.read((m) => m.getStats(t));

  reset: Repository["reset"] = () => this.write(async (m) => m.replaceSnapshot(this.seed()));
}
