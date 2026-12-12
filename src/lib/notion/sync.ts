import { previewBlocks, eventToNotionBlocks, type BlockPreview } from "./blocks";
import { describeNotionError, NotionService } from "./client";
import type { ImportedEventFields } from "./mapping";
import type { Repository } from "../repository/types";
import { normalize, slugify } from "../text";
import type { Event, SyncLog } from "../types";

export interface ExportOutcome {
  mode: "live" | "local";
  event: Event;
  pageId: string | null;
  url: string | null;
  blocksCount: number;
  preview: BlockPreview[];
  log: SyncLog;
}

/** Exporte un événement vers Notion ; sans connexion, convertit la fiche en blocs sans rien envoyer. */
export async function exportEventToNotion(
  repo: Repository,
  eventId: string,
  service: { service: NotionService; databaseId: string } | null,
  now: () => Date = () => new Date(),
): Promise<ExportOutcome> {
  const event = await repo.getEvent(eventId);
  if (!event) throw new NotFoundError("Événement introuvable.");
  const communities = await repo.listCommunities();
  const blocks = eventToNotionBlocks(event, communities);
  const preview = previewBlocks(blocks);

  if (!service) {
    const updated = (await repo.updateEvent(event.id, { syncedAt: now().toISOString() })) ?? event;
    const log = await repo.addSyncLog({
      direction: "export",
      target: event.title,
      status: "simule",
      itemsCount: 1,
      detail: `Fiche et bilan convertis en ${blocks.length} blocs Notion (aperçu, aucune donnée envoyée).`,
    });
    return { mode: "local", event: updated, pageId: null, url: null, blocksCount: blocks.length, preview, log };
  }

  try {
    const result = await service.service.exportEvent(event, communities, service.databaseId);
    const updated =
      (await repo.updateEvent(event.id, { notionPageId: result.pageId, syncedAt: now().toISOString() })) ?? event;
    const log = await repo.addSyncLog({
      direction: "export",
      target: event.title,
      status: "succes",
      itemsCount: 1,
      detail: `${result.created ? "Page créée" : "Page mise à jour"} : ${result.blocksCount} blocs envoyés.`,
    });
    return { mode: "live", event: updated, pageId: result.pageId, url: result.url, blocksCount: result.blocksCount, preview, log };
  } catch (error) {
    await repo.addSyncLog({ direction: "export", target: event.title, status: "echec", itemsCount: 0, detail: describeNotionError(error) });
    throw new NotionSyncError(describeNotionError(error));
  }
}

export interface ImportOutcome {
  mode: "live" | "local";
  created: number;
  updated: number;
  skipped: number;
  log: SyncLog;
}

/** Fusionne des fiches lues dans Notion avec les archives (rapprochement par page, référence, puis titre et date). */
export async function mergeImportedEvents(repo: Repository, items: ImportedEventFields[], now: () => Date) {
  const existing = await repo.listEvents();
  let created = 0;
  let updated = 0;
  let skipped = 0;
  for (const item of items) {
    if (!item.startDate) {
      skipped++;
      continue;
    }
    const match =
      existing.find((e) => e.notionPageId === item.notionPageId) ??
      (item.reference ? existing.find((e) => e.id === item.reference) : undefined) ??
      existing.find((e) => normalize(e.title) === normalize(item.title) && e.startDate === item.startDate);
    const common = {
      title: item.title,
      startDate: item.startDate,
      endDate: item.endDate && item.endDate >= item.startDate ? item.endDate : item.startDate,
      notionPageId: item.notionPageId,
      syncedAt: now().toISOString(),
      ...(item.category ? { category: item.category } : {}),
      ...(item.status ? { status: item.status } : {}),
      ...(item.space ? { space: item.space } : {}),
      ...(item.venue ? { venue: item.venue } : {}),
      ...(item.expectedAttendees !== undefined ? { expectedAttendees: item.expectedAttendees } : {}),
      ...(item.actualAttendees !== undefined ? { actualAttendees: item.actualAttendees } : {}),
      ...(item.budgetFcfa !== undefined ? { budgetFcfa: item.budgetFcfa } : {}),
      ...(item.summary ? { summary: item.summary } : {}),
    };
    if (match) {
      await repo.updateEvent(match.id, common);
      updated++;
    } else {
      const event = await repo.createEvent({
        slug: slugify(item.title),
        title: item.title,
        category: item.category ?? "debat-idees",
        startDate: common.startDate,
        endDate: common.endDate,
        space: item.space ?? "ift",
        venue: item.venue || "",
        status: item.status ?? "a-valider",
        expectedAttendees: item.expectedAttendees ?? null,
        actualAttendees: item.actualAttendees ?? null,
        budgetFcfa: item.budgetFcfa ?? null,
        summary: item.summary,
        notes: "Fiche importée depuis Notion.",
        communityIds: [],
      });
      await repo.updateEvent(event.id, { notionPageId: item.notionPageId, syncedAt: common.syncedAt });
      created++;
    }
  }
  return { created, updated, skipped };
}

export async function importEventsFromNotion(
  repo: Repository,
  service: { service: NotionService; databaseId: string } | null,
  now: () => Date = () => new Date(),
): Promise<ImportOutcome> {
  if (!service) {
    const count = (await repo.listEvents()).length;
    const log = await repo.addSyncLog({
      direction: "import",
      target: "Base Événements",
      status: "simule",
      itemsCount: count,
      detail: `${count} fiches comparées, aucune modification (Notion non connecté).`,
    });
    return { mode: "local", created: 0, updated: 0, skipped: 0, log };
  }
  try {
    const items = await service.service.importEvents(service.databaseId);
    const { created, updated, skipped } = await mergeImportedEvents(repo, items, now);
    const log = await repo.addSyncLog({
      direction: "import",
      target: "Base Événements",
      status: "succes",
      itemsCount: items.length,
      detail: `${items.length} pages lues : ${created} créées, ${updated} mises à jour, ${skipped} ignorées (sans date).`,
    });
    return { mode: "live", created, updated, skipped, log };
  } catch (error) {
    const log = await repo.addSyncLog({
      direction: "import",
      target: "Base Événements",
      status: "echec",
      itemsCount: 0,
      detail: describeNotionError(error),
    });
    throw new NotionSyncError(log.detail);
  }
}

export class NotionSyncError extends Error {}
export class NotFoundError extends Error {}
