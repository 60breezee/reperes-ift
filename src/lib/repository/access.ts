import "server-only";
import { MemoryAccessRepository } from "./access-memory";
import type { AccessRepository } from "./access-types";
import { resolveStore, storeNamespace } from "./index";

export type * from "./access-types";

/**
 * Point d'entrée vers les comptes, les sessions et le journal d'audit. Même règle de choix que
 * les données métier : Postgres (Neon) en production, fichier JSON local en développement.
 * REPERES_ACCESS_FILE fixe l'emplacement du fichier ; la valeur « :memory: » désactive toute écriture sur disque.
 */
const globalForAccess = globalThis as unknown as { __reperesAccessRepo?: Promise<AccessRepository> };

async function createFileRepository(): Promise<AccessRepository> {
  const configured = process.env.REPERES_ACCESS_FILE?.trim();
  if (configured === ":memory:") return new MemoryAccessRepository();
  const [{ tmpdir }, { join }] = await Promise.all([import("node:os"), import("node:path")]);
  return new MemoryAccessRepository(configured || join(tmpdir(), "reperes-access.json")).init();
}

export async function getAccessRepository(): Promise<AccessRepository> {
  if (resolveStore() === "postgres") {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL manquant.");
    const [{ neon }, { PostgresAccessRepository }] = await Promise.all([import("@neondatabase/serverless"), import("./access-postgres")]);
    return new PostgresAccessRepository(neon(url), storeNamespace());
  }
  globalForAccess.__reperesAccessRepo ??= createFileRepository();
  return globalForAccess.__reperesAccessRepo;
}
