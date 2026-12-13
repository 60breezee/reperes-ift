import "server-only";
import { MemoryRepository } from "./memory";
import type { Repository } from "./types";

export type * from "./types";

/**
 * Point d'entrée unique vers les données.
 *
 * - Production (Vercel) : Postgres (Neon), durable et partagé entre toutes les instances.
 * - Développement et tests : mémoire + fichier JSON local.
 *
 * REPERES_STORE=postgres|file force le choix. Sur Vercel sans base configurée, l'application
 * refuse de démarrer plutôt que d'écrire dans un répertoire temporaire qui serait perdu.
 */
const globalForRepo = globalThis as unknown as { __reperesRepo?: Promise<Repository> };

export type StoreKind = "postgres" | "file";

export function resolveStore(env: Record<string, string | undefined> = process.env): StoreKind {
  const forced = env.REPERES_STORE?.trim();
  if (forced === "postgres" || forced === "file") return forced;
  if (env.DATABASE_URL && env.VERCEL) return "postgres";
  if (env.VERCEL) throw new Error("Stockage durable non configuré : définissez DATABASE_URL (Postgres).");
  return "file";
}

/** Espace de noms des données dans la base : « prod » par défaut, un espace dédié pour les tests. */
export function storeNamespace(env: Record<string, string | undefined> = process.env) {
  return env.REPERES_DB_NAMESPACE?.trim() || "prod";
}

async function createFileRepository(): Promise<Repository> {
  const [{ tmpdir }, { join }] = await Promise.all([import("node:os"), import("node:path")]);
  const filePath = process.env.REPERES_DATA_FILE || join(tmpdir(), "reperes-data.json");
  return new MemoryRepository({ filePath }).init();
}

export async function getRepository(): Promise<Repository> {
  if (resolveStore() === "postgres") {
    const { createSql, PostgresRepository } = await import("./postgres");
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL manquant.");
    // Une instance par appel : l'état chargé n'est jamais partagé entre deux requêtes.
    return new PostgresRepository(createSql(url), storeNamespace());
  }
  globalForRepo.__reperesRepo ??= createFileRepository();
  return globalForRepo.__reperesRepo;
}
