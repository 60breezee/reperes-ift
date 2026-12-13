import { previewBlocks, eventToNotionBlocks, type BlockPreview } from "./blocks";
import { describeNotionError, NotionService } from "./client";
import type { ImportedEventFields } from "./mapping";
import type { Repository } from "../repository/types";
import { CATEGORY_LABELS, EVENT_STATUS, SPACES } from "../labels";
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
  /** Pages lues dans Notion. */
  read: number;
  created: number;
  updated: number;
  /** Fiches déjà identiques dans Repères : aucune écriture. */
  unchanged: number;
  /** Fiches non importées (sans date, ou doublon d'une autre page Notion). */
  skipped: number;
  log: SyncLog;
}

/** Situation d'une page Notion par rapport aux archives de Repères. */
export type ImportState = "nouveau" | "a-mettre-a-jour" | "a-jour" | "sans-date" | "doublon";

export interface ImportRow {
  item: ImportedEventFields;
  state: ImportState;
  /** Fiche Repères rapprochée de la page Notion (par page, référence, puis titre et date). */
  match: Event | null;
}

/** Titre comparable : sans accents, majuscules, ponctuation ni espaces insécables (« TECH MEET UP : … » = « TECH MEET UP: … »). */
const titleKey = (title: string) => normalize(title).replace(/[^a-z0-9]+/g, " ").trim();

/** Date de fin retenue : jamais avant le début. */
const endOf = (item: ImportedEventFields, start: string) => (item.endDate && item.endDate >= start ? item.endDate : start);

/** Champs de Repères qui changeraient si la page Notion était importée (les valeurs vides de Notion n'effacent rien). */
export function importChanges(event: Event, item: ImportedEventFields): Partial<Event> {
  const start = item.startDate as string;
  const end = endOf(item, start);
  const next: Partial<Event> = {};
  if (item.title && item.title !== "Événement sans titre" && item.title !== event.title) next.title = item.title;
  if (start !== event.startDate) next.startDate = start;
  if (end !== event.endDate) next.endDate = end;
  if (item.category && item.category !== event.category) next.category = item.category;
  if (item.status && item.status !== event.status) next.status = item.status;
  if (item.space && item.space !== event.space) next.space = item.space;
  // Le lieu détaillé d'une fiche existante n'est jamais remplacé par le simple nom d'espace de Notion.
  if (item.venue && !event.venue) next.venue = item.venue;
  if (typeof item.expectedAttendees === "number" && item.expectedAttendees !== event.expectedAttendees) next.expectedAttendees = item.expectedAttendees;
  if (typeof item.actualAttendees === "number" && item.actualAttendees !== event.actualAttendees) next.actualAttendees = item.actualAttendees;
  if (typeof item.budgetFcfa === "number" && item.budgetFcfa !== event.budgetFcfa) next.budgetFcfa = item.budgetFcfa;
  if (item.summary && item.summary !== event.summary) next.summary = item.summary;
  if (item.notionPageId !== event.notionPageId) next.notionPageId = item.notionPageId;
  return next;
}

/**
 * Prépare l'import sans rien écrire : pour chaque page Notion, nouvelle fiche, mise à jour, déjà à jour,
 * sans date ou doublon (autre page Notion déjà rapprochée de la même fiche).
 */
export function planImport(existing: Event[], items: ImportedEventFields[]): ImportRow[] {
  const claimed = new Set<string>();
  const batch: { notionPageId: string; key: string }[] = [];
  const keyOf = (title: string, start: string) => titleKey(title) + "|" + start;
  return items.map((item): ImportRow => {
    if (!item.startDate) return { item, state: "sans-date", match: null };
    const key = keyOf(item.title, item.startDate);
    const match =
      existing.find((e) => e.notionPageId === item.notionPageId) ??
      (item.reference ? existing.find((e) => e.id === item.reference) : undefined) ??
      existing.find((e) => titleKey(e.title) === titleKey(item.title) && e.startDate === item.startDate);
    if (!match) {
      if (batch.some((b) => b.key === key && b.notionPageId !== item.notionPageId)) return { item, state: "doublon", match: null };
      batch.push({ notionPageId: item.notionPageId, key });
      return { item, state: "nouveau", match: null };
    }
    // Une fiche déjà reliée à une autre page Notion, ou déjà reprise plus haut dans la liste : doublon.
    if ((match.notionPageId && match.notionPageId !== item.notionPageId) || claimed.has(match.id)) return { item, state: "doublon", match };
    claimed.add(match.id);
    return { item, state: Object.keys(importChanges(match, item)).length ? "a-mettre-a-jour" : "a-jour", match };
  });
}

/** Fusionne des fiches lues dans Notion avec les archives : jamais de suppression, jamais de doublon, idempotent. */
export async function mergeImportedEvents(repo: Repository, items: ImportedEventFields[], now: () => Date) {
  const rows = planImport(await repo.listEvents(), items);
  let created = 0;
  let updated = 0;
  let unchanged = 0;
  let skipped = 0;
  const syncedAt = now().toISOString();
  for (const { item, state, match } of rows) {
    if (state === "sans-date" || state === "doublon") {
      skipped++;
    } else if (state === "a-jour") {
      unchanged++;
    } else if (state === "a-mettre-a-jour" && match) {
      await repo.updateEvent(match.id, { ...importChanges(match, item), syncedAt });
      updated++;
    } else {
      const start = item.startDate as string;
      const event = await repo.createEvent({
        slug: slugify(item.title),
        title: item.title,
        category: item.category ?? "debat-idees",
        startDate: start,
        endDate: endOf(item, start),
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
      await repo.updateEvent(event.id, { notionPageId: item.notionPageId, syncedAt });
      created++;
    }
  }
  return { created, updated, unchanged, skipped };
}

/** Ligne de l'écran d'import : une page Notion, avec sa situation. */
export interface ImportRecordView {
  notionPageId: string;
  title: string;
  startDate: string | null;
  endDate: string | null;
  category: string | null;
  status: string | null;
  space: string | null;
  state: ImportState;
  /** Lien vers la fiche Repères rapprochée, s'il y en a une. */
  href: string | null;
}

export interface ImportPreview {
  dataSourceTitle: string;
  records: ImportRecordView[];
  counts: Record<ImportState, number>;
}

export function describeImport(rows: ImportRow[], dataSourceTitle: string): ImportPreview {
  const counts: Record<ImportState, number> = { nouveau: 0, "a-mettre-a-jour": 0, "a-jour": 0, "sans-date": 0, doublon: 0 };
  const records = rows.map(({ item, state, match }) => {
    counts[state]++;
    return {
      notionPageId: item.notionPageId,
      title: item.title,
      startDate: item.startDate,
      endDate: item.endDate,
      category: item.category ? CATEGORY_LABELS[item.category] : null,
      status: item.status ? EVENT_STATUS[item.status].label : null,
      space: item.space ? SPACES[item.space].label : item.venue || null,
      state,
      href: match ? "/evenements/" + match.slug : null,
    };
  });
  records.sort((a, b) => (b.startDate ?? "").localeCompare(a.startDate ?? "") || a.title.localeCompare(b.title, "fr"));
  return { dataSourceTitle, records, counts };
}

/** Lit la base Notion et la compare aux archives, sans rien écrire. */
export async function previewNotionImport(repo: Repository, service: { service: NotionService; databaseId: string }): Promise<ImportPreview> {
  const { dataSourceTitle, items } = await service.service.readEvents(service.databaseId);
  return describeImport(planImport(await repo.listEvents(), items), dataSourceTitle);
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
      detail: count + " fiches comparées, aucune modification (Notion non connecté).",
    });
    return { mode: "local", read: 0, created: 0, updated: 0, unchanged: 0, skipped: 0, log };
  }
  try {
    const { items } = await service.service.readEvents(service.databaseId);
    const { created, updated, unchanged, skipped } = await mergeImportedEvents(repo, items, now);
    const log = await repo.addSyncLog({
      direction: "import",
      target: "Base Événements",
      status: "succes",
      itemsCount: items.length,
      detail: items.length + " pages lues : " + created + " ajoutées, " + updated + " mises à jour, " + unchanged + " déjà à jour, " + skipped + " ignorées (sans date ou en double).",
    });
    return { mode: "live", read: items.length, created, updated, unchanged, skipped, log };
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
