import { Client, isNotionClientError, APIErrorCode, type BlockObjectRequest } from "@notionhq/client";
import type { Community, Event } from "../types";
import { chunkBlocks, eventToNotionBlocks, NOTION_BLOCKS_PER_REQUEST } from "./blocks";
import {
  eventToNotionProperties,
  notionPageToEventFields,
  resolvePropertyMapping,
  type ImportedEventFields,
  type NotionSchema,
  type PropertyMapping,
} from "./mapping";
import { RateLimiter } from "./rate-limit";

/** Version de l'API fixée : bases à data sources multiples (`data_source_id`). */
export const NOTION_VERSION = "2025-09-03";

export type NotionApi = Pick<Client, "users" | "databases" | "dataSources" | "pages" | "blocks">;

export function createNotionClient(apiKey: string): NotionApi {
  return new Client({
    auth: apiKey,
    // Adresse de l'API : celle de Notion, sauf pour les essais locaux contre un serveur de test.
    ...(process.env.NOTION_API_BASE_URL ? { baseUrl: process.env.NOTION_API_BASE_URL } : {}),
    notionVersion: NOTION_VERSION,
    timeoutMs: 20_000,
    retry: { maxRetries: 4, initialRetryDelayMs: 800, maxRetryDelayMs: 30_000 },
  });
}

/** Message d'erreur Notion lisible par l'équipe. */
export function describeNotionError(error: unknown): string {
  if (isNotionClientError(error)) {
    switch (error.code) {
      case APIErrorCode.Unauthorized:
        return "Clé d'intégration refusée par Notion. Vérifiez qu'elle est complète et active.";
      case APIErrorCode.ObjectNotFound:
        return "Base introuvable. Partagez-la avec l'intégration (menu « Connexions » de la base) et vérifiez son identifiant.";
      case APIErrorCode.RestrictedResource:
        return "L'intégration n'a pas les droits nécessaires sur cette base.";
      case APIErrorCode.RateLimited:
        return "Notion limite temporairement les requêtes. Réessayez dans une minute.";
      case APIErrorCode.ValidationError:
        return `Notion a refusé les données envoyées : ${error.message}`;
      default:
        return `Erreur Notion : ${error.message}`;
    }
  }
  return error instanceof Error ? error.message : "Erreur inconnue lors de l'appel à Notion.";
}

/** Normalise un identifiant ou une URL Notion en UUID. */
export function normalizeNotionId(input: string): string {
  const hex = input.replace(/-/g, "").match(/[0-9a-f]{32}(?![0-9a-f])/i)?.[0];
  if (!hex) return input.trim();
  const h = hex.toLowerCase();
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export interface ConnectionReport {
  workspaceName: string | null;
  integrationName: string | null;
  dataSourceId: string;
  dataSourceTitle: string;
  mapping: PropertyMapping[];
}

export interface ExportResult {
  pageId: string;
  url: string | null;
  blocksCount: number;
  created: boolean;
}

/** Accès Notion limité à 3 requêtes par seconde, avec cache des data sources. */
export class NotionService {
  private readonly dataSourceCache = new Map<string, string>();
  private readonly schemaCache = new Map<string, { schema: NotionSchema; title: string }>();

  constructor(
    private readonly api: NotionApi,
    private readonly limiter = new RateLimiter(),
  ) {}

  private call<T>(fn: () => Promise<T>): Promise<T> {
    return this.limiter.schedule(fn);
  }

  /** Base (`database_id`) → première data source (`data_source_id`). Accepte aussi directement un data_source_id. */
  async resolveDataSourceId(databaseOrDataSourceId: string): Promise<string> {
    const id = normalizeNotionId(databaseOrDataSourceId);
    const cached = this.dataSourceCache.get(id);
    if (cached) return cached;
    try {
      const db = (await this.call(() => this.api.databases.retrieve({ database_id: id }))) as { data_sources?: { id: string }[] };
      const ds = db.data_sources?.[0]?.id;
      if (!ds) throw new Error("Cette base Notion ne contient aucune source de données.");
      this.dataSourceCache.set(id, ds);
      return ds;
    } catch (error) {
      if (isNotionClientError(error) && error.code === APIErrorCode.ObjectNotFound) {
        await this.call(() => this.api.dataSources.retrieve({ data_source_id: id }));
        this.dataSourceCache.set(id, id);
        return id;
      }
      throw error;
    }
  }

  async getSchema(dataSourceId: string): Promise<{ schema: NotionSchema; title: string }> {
    const cached = this.schemaCache.get(dataSourceId);
    if (cached) return cached;
    const ds = (await this.call(() => this.api.dataSources.retrieve({ data_source_id: dataSourceId }))) as {
      properties: NotionSchema;
      title?: { plain_text: string }[];
    };
    const value = { schema: ds.properties, title: (ds.title ?? []).map((t) => t.plain_text).join("") || "Sans titre" };
    this.schemaCache.set(dataSourceId, value);
    return value;
  }

  async testConnection(databaseId: string): Promise<ConnectionReport> {
    const me = (await this.call(() => this.api.users.me({}))) as {
      name?: string | null;
      bot?: { workspace_name?: string | null };
    };
    const dataSourceId = await this.resolveDataSourceId(databaseId);
    const { schema, title } = await this.getSchema(dataSourceId);
    return {
      workspaceName: me.bot?.workspace_name ?? null,
      integrationName: me.name ?? null,
      dataSourceId,
      dataSourceTitle: title,
      mapping: resolvePropertyMapping(schema),
    };
  }

  /** Lit toutes les pages d'une data source (pagination par curseur, 100 par page). */
  async queryAll(dataSourceId: string, maxPages = 20) {
    const results: { id: string; properties: Record<string, never> }[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < maxPages; page++) {
      const res = (await this.call(() =>
        this.api.dataSources.query({ data_source_id: dataSourceId, page_size: 100, start_cursor: cursor }),
      )) as { results: { object: string; id: string; properties?: Record<string, never> }[]; has_more: boolean; next_cursor: string | null };
      for (const r of res.results) if (r.object === "page" && r.properties) results.push({ id: r.id, properties: r.properties });
      if (!res.has_more || !res.next_cursor) break;
      cursor = res.next_cursor;
    }
    return results;
  }

  async importEvents(databaseId: string): Promise<ImportedEventFields[]> {
    return (await this.readEvents(databaseId)).items;
  }

  /** Lit les fiches de la base Événements (sans rien écrire) avec le nom de la base. */
  async readEvents(databaseId: string): Promise<{ dataSourceTitle: string; items: ImportedEventFields[] }> {
    const dataSourceId = await this.resolveDataSourceId(databaseId);
    const { schema, title } = await this.getSchema(dataSourceId);
    const pages = await this.queryAll(dataSourceId);
    return { dataSourceTitle: title, items: pages.map((p) => notionPageToEventFields(p, schema)) };
  }

  private async appendChildren(blockId: string, blocks: BlockObjectRequest[]) {
    for (const batch of chunkBlocks(blocks)) {
      await this.call(() => this.api.blocks.children.append({ block_id: blockId, children: batch }));
    }
  }

  private async clearChildren(pageId: string) {
    let cursor: string | undefined;
    const ids: string[] = [];
    do {
      const res = await this.call(() => this.api.blocks.children.list({ block_id: pageId, page_size: 100, start_cursor: cursor }));
      ids.push(...res.results.map((b) => b.id));
      cursor = res.has_more ? (res.next_cursor ?? undefined) : undefined;
    } while (cursor);
    for (const id of ids) await this.call(() => this.api.blocks.delete({ block_id: id }));
  }

  /** Page de la base dont la propriété « ID Repères » vaut l'identifiant de la fiche (null si absente ou sans cette propriété). */
  async findPageByReference(dataSourceId: string, schema: NotionSchema, reference: string): Promise<string | null> {
    const ref = resolvePropertyMapping(schema).find((m) => m.field === "reference");
    if (!ref?.notionName || ref.notionType !== "rich_text") return null;
    const res = (await this.call(() =>
      this.api.dataSources.query({
        data_source_id: dataSourceId,
        page_size: 5,
        filter: { property: ref.notionName as string, rich_text: { equals: reference } },
      }),
    )) as { results: { object: string; id: string; archived?: boolean; in_trash?: boolean }[] };
    const page = res.results.find((r) => r.object === "page" && !r.archived && !r.in_trash);
    return page?.id ?? null;
  }

  /** Crée ou met à jour la page Notion d'un événement, avec son bilan en blocs. */
  async exportEvent(event: Event, communities: Community[], databaseId: string): Promise<ExportResult> {
    const dataSourceId = await this.resolveDataSourceId(databaseId);
    const { schema } = await this.getSchema(dataSourceId);
    const properties = eventToNotionProperties(event, schema) as Parameters<NotionApi["pages"]["create"]>[0]["properties"];
    const blocks = eventToNotionBlocks(event, communities);

    // Page existante : d'abord l'identifiant mémorisé, sinon la propriété « ID Repères » de la base
    // (la page reste retrouvée même si l'identifiant mémorisé a été perdu) : jamais de doublon.
    const candidates = [event.notionPageId, await this.findPageByReference(dataSourceId, schema, event.id)].filter(
      (id, i, all): id is string => Boolean(id) && all.indexOf(id) === i,
    );
    for (const pageId of candidates) {
      try {
        const page = (await this.call(() => this.api.pages.update({ page_id: pageId, properties }))) as { id: string; url?: string };
        await this.clearChildren(page.id);
        await this.appendChildren(page.id, blocks);
        return { pageId: page.id, url: page.url ?? null, blocksCount: blocks.length, created: false };
      } catch (error) {
        if (!(isNotionClientError(error) && error.code === APIErrorCode.ObjectNotFound)) throw error;
        // Page supprimée côté Notion : on essaie la suivante, puis on recrée la fiche.
      }
    }

    const [first, ...rest] = chunkBlocks(blocks, NOTION_BLOCKS_PER_REQUEST);
    const page = (await this.call(() =>
      this.api.pages.create({
        parent: { type: "data_source_id", data_source_id: dataSourceId },
        properties,
        children: first ?? [],
      }),
    )) as { id: string; url?: string };
    for (const batch of rest) await this.appendChildren(page.id, batch);
    return { pageId: page.id, url: page.url ?? null, blocksCount: blocks.length, created: true };
  }
}
