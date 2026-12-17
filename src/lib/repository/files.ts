import "server-only";
import { resolveStore, storeNamespace } from "./index";

/**
 * Fichiers binaires du portail (affiches d'événements). Ils sont conservés à part des fiches :
 * l'état des fiches est relu à chaque requête, une image ne doit pas y être mêlée.
 *
 * Même règle de choix que les données métier : Postgres (Neon) en production, où le système de
 * fichiers du serveur est effacé à chaque déploiement ; répertoire local en développement.
 */
export interface StoredFile {
  id: string;
  contentType: string;
  bytes: Uint8Array;
}

export interface FileStore {
  put(file: StoredFile): Promise<void>;
  get(id: string): Promise<StoredFile | null>;
  delete(id: string): Promise<void>;
}

type FsModule = typeof import("node:fs");
type PathModule = typeof import("node:path");

/** Fichiers en mémoire, recopiés dans un répertoire local s'il est fourni (survit aux redémarrages). */
export class MemoryFileStore implements FileStore {
  private readonly files = new Map<string, StoredFile>();
  private fs: FsModule | null = null;
  private path: PathModule | null = null;

  constructor(private readonly directory?: string) {}

  async init(): Promise<this> {
    if (!this.directory) return this;
    [this.fs, this.path] = await Promise.all([import("node:fs"), import("node:path")]);
    try {
      this.fs.mkdirSync(this.directory, { recursive: true });
    } catch (error) {
      console.error("Répertoire des fichiers inaccessible :", error);
      this.fs = null;
    }
    return this;
  }

  private location(id: string) {
    return this.fs && this.path && this.directory ? this.path.join(this.directory, encodeURIComponent(id)) : null;
  }

  async put(file: StoredFile) {
    this.files.set(file.id, { ...file, bytes: new Uint8Array(file.bytes) });
    const location = this.location(file.id);
    if (!location) return;
    try {
      this.fs!.writeFileSync(location, file.bytes);
      this.fs!.writeFileSync(`${location}.type`, file.contentType);
    } catch (error) {
      console.error("Écriture du fichier impossible :", error);
    }
  }

  async get(id: string) {
    const cached = this.files.get(id);
    if (cached) return { ...cached, bytes: new Uint8Array(cached.bytes) };
    const location = this.location(id);
    if (!location) return null;
    try {
      const file = { id, contentType: this.fs!.readFileSync(`${location}.type`, "utf8"), bytes: new Uint8Array(this.fs!.readFileSync(location)) };
      this.files.set(id, file);
      return { ...file, bytes: new Uint8Array(file.bytes) };
    } catch {
      return null;
    }
  }

  async delete(id: string) {
    this.files.delete(id);
    const location = this.location(id);
    if (!location) return;
    for (const target of [location, `${location}.type`]) {
      try {
        this.fs!.rmSync(target, { force: true });
      } catch {
        /* fichier déjà absent */
      }
    }
  }
}

/** Fonction SQL à gabarit étiqueté : celle de Neon en production, un adaptateur PGlite dans les tests. */
export type FileSql = (strings: TemplateStringsArray, ...values: unknown[]) => PromiseLike<unknown>;

const globalForFiles = globalThis as unknown as { __reperesFileStore?: Promise<FileStore>; __reperesFilesSchema?: Promise<void> };

async function ensureFilesSchema(sql: FileSql): Promise<void> {
  await sql`create table if not exists reperes_files (
    ns text not null,
    id text not null,
    content_type text not null,
    data bytea not null,
    created_at timestamptz not null default now(),
    primary key (ns, id)
  )`;
}

/**
 * Fichiers sur Postgres. Le contenu transite en base64 : le pilote HTTP de Neon n'échange que du texte.
 */
export class PostgresFileStore implements FileStore {
  private ready: Promise<void> | null = null;

  constructor(
    private readonly sql: FileSql,
    private readonly ns: string,
    /** Vrai : le schéma n'est vérifié qu'une fois par processus (une fonction SQL est créée à chaque requête). */
    private readonly shared = false,
  ) {}

  private schema(): Promise<void> {
    if (this.shared) {
      globalForFiles.__reperesFilesSchema ??= ensureFilesSchema(this.sql);
      globalForFiles.__reperesFilesSchema.catch(() => (globalForFiles.__reperesFilesSchema = undefined));
      return globalForFiles.__reperesFilesSchema;
    }
    this.ready ??= ensureFilesSchema(this.sql);
    return this.ready;
  }

  async put(file: StoredFile) {
    await this.schema();
    const data = Buffer.from(file.bytes).toString("base64");
    await this.sql`insert into reperes_files (ns, id, content_type, data)
      values (${this.ns}, ${file.id}, ${file.contentType}, decode(${data}, 'base64'))
      on conflict (ns, id) do update set content_type = excluded.content_type, data = excluded.data`;
  }

  async get(id: string) {
    await this.schema();
    const rows = (await this.sql`select content_type, encode(data, 'base64') as data from reperes_files where ns = ${this.ns} and id = ${id}`) as { content_type: string; data: string }[];
    const row = rows[0];
    return row ? { id, contentType: row.content_type, bytes: new Uint8Array(Buffer.from(row.data, "base64")) } : null;
  }

  async delete(id: string) {
    await this.schema();
    await this.sql`delete from reperes_files where ns = ${this.ns} and id = ${id}`;
  }
}

async function createLocalStore(): Promise<FileStore> {
  const configured = process.env.REPERES_FILES_DIR?.trim();
  if (configured === ":memory:") return new MemoryFileStore();
  const [{ tmpdir }, { join }] = await Promise.all([import("node:os"), import("node:path")]);
  const base = process.env.REPERES_DATA_FILE?.trim();
  return new MemoryFileStore(configured || (base ? `${base}.fichiers` : join(tmpdir(), "reperes-fichiers"))).init();
}

export async function getFileStore(): Promise<FileStore> {
  if (resolveStore() === "postgres") {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL manquant.");
    const { neon } = await import("@neondatabase/serverless");
    return new PostgresFileStore(neon(url), storeNamespace(), true);
  }
  globalForFiles.__reperesFileStore ??= createLocalStore();
  return globalForFiles.__reperesFileStore;
}
