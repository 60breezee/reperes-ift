import "server-only";
import { MemoryRepository } from "./memory";
import type { Repository } from "./types";

export type * from "./types";

/**
 * Point d'entrée unique vers les données.
 *
 * Aujourd'hui : mode démonstration (mémoire + fichier JSON dans le répertoire temporaire).
 * Pour brancher Postgres ou Supabase : créer `postgres.ts` qui implémente `Repository`,
 * puis le retourner ici lorsque `DATABASE_URL` est défini. Ni les pages ni les routes API
 * n'ont à changer.
 */
const globalForRepo = globalThis as unknown as { __reperesRepo?: Promise<Repository> };

async function createRepository(): Promise<Repository> {
  const [{ tmpdir }, { join }] = await Promise.all([import("node:os"), import("node:path")]);
  const filePath = process.env.REPERES_DATA_FILE || join(tmpdir(), "reperes-demo.json");
  return new MemoryRepository({ filePath }).init();
}

export function getRepository(): Promise<Repository> {
  globalForRepo.__reperesRepo ??= createRepository();
  return globalForRepo.__reperesRepo;
}
