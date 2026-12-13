import "server-only";
import { createHash } from "node:crypto";
import { createNotionClient, NotionService } from "./client";
import { getNotionConfig, type NotionConfig } from "./config";

const globalForNotion = globalThis as unknown as { __reperesNotion?: Map<string, NotionService> };

/** Un service par clé d'intégration : le cache des data sources et la file d'attente sont partagés. */
export function serviceFor(apiKey: string): NotionService {
  globalForNotion.__reperesNotion ??= new Map();
  const id = createHash("sha256").update(apiKey).digest("hex");
  let service = globalForNotion.__reperesNotion.get(id);
  if (!service) {
    service = new NotionService(createNotionClient(apiKey));
    globalForNotion.__reperesNotion.set(id, service);
  }
  return service;
}

export async function getActiveNotion(): Promise<{ config: NotionConfig; service: NotionService; databaseId: string } | null> {
  const config = await getNotionConfig();
  if (!config) return null;
  return { config, service: serviceFor(config.apiKey), databaseId: config.eventsDatabaseId };
}

const connectionCache = new Map<string, { at: number; value: Awaited<ReturnType<NotionService["testConnection"]>> }>();
/** Durée de mise en cache de l'état de connexion. */
const CONNECTION_TTL_MS = 60_000;

/** État de la connexion, mis en cache 60 s : la page Notion s'affiche sans refaire tous les appels. */
export async function testConnectionCached(active: { service: NotionService; databaseId: string }) {
  const key = active.databaseId;
  const hit = connectionCache.get(key);
  if (hit && Date.now() - hit.at < CONNECTION_TTL_MS) return hit.value;
  const value = await active.service.testConnection(active.databaseId);
  connectionCache.set(key, { at: Date.now(), value });
  return value;
}
