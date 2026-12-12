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
