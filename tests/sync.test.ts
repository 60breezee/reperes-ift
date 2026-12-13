import { createFixtureSnapshot } from "./fixtures";
import { describe, expect, it } from "vitest";
import { describeImport, exportEventToNotion, importEventsFromNotion, mergeImportedEvents, NotFoundError, planImport, previewNotionImport } from "@/lib/notion/sync";
import { NotionService, type NotionApi } from "@/lib/notion/client";
import { summarizeImport } from "@/lib/notion/summary";
import type { ImportedEventFields } from "@/lib/notion/mapping";
import { MemoryRepository } from "@/lib/repository/memory";

const NOW = () => new Date("2026-12-12T12:00:00Z");

describe("synchronisation Notion ", () => {
  it("simule l'export, journalise et renvoie l'aperçu des blocs", async () => {
    const repo = await new MemoryRepository({ seed: createFixtureSnapshot, now: NOW }).init();
    const out = await exportEventToNotion(repo, "EVT-2026-0034", null, NOW);
    expect(out.mode).toBe("local");
    expect(out.blocksCount).toBe(out.preview.length);
    expect(out.event.syncedAt).toBe("2026-12-12T12:00:00.000Z");
    expect(out.log).toMatchObject({ direction: "export", status: "simule", itemsCount: 1 });
    await expect(exportEventToNotion(repo, "inconnu", null, NOW)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("simule l'import sans modifier les archives", async () => {
    const repo = await new MemoryRepository({ seed: createFixtureSnapshot, now: NOW }).init();
    const before = (await repo.listEvents()).length;
    const out = await importEventsFromNotion(repo, null, NOW);
    expect(out).toMatchObject({ mode: "local", created: 0, updated: 0 });
    expect((await repo.listEvents()).length).toBe(before);
  });
});

describe("fusion des fiches importées", () => {
  it("met à jour par page Notion, crée les nouvelles fiches « À valider » et ignore celles sans date", async () => {
    const repo = await new MemoryRepository({ seed: createFixtureSnapshot, now: NOW }).init();
    const result = await mergeImportedEvents(
      repo,
      [
        { notionPageId: "1f3a9c2e-7b41-4d0a-9a51-6c2f8e0d4b11", title: "Nuit des Idées 2026 — « Habiter le monde »", startDate: "2026-01-29", endDate: "2026-01-29", venue: "", summary: "", actualAttendees: 730 },
        { notionPageId: "new-1", title: "Concert classique violon et violoncelle", startDate: "2027-02-26", endDate: null, venue: "Salle de conférence", space: "salle-conference", category: "musique", summary: "" },
        { notionPageId: "new-2", title: "Sans date", startDate: null, endDate: null, venue: "", summary: "" },
      ],
      NOW,
    );
    expect(result).toEqual({ created: 1, updated: 1, unchanged: 0, skipped: 1 });
    expect((await repo.getEvent("EVT-2026-0018"))?.actualAttendees).toBe(730);
    const created = (await repo.listEvents({ q: "violoncelle" }))[0];
    expect(created).toMatchObject({ status: "a-valider", space: "salle-conference", notionPageId: "new-1", endDate: "2027-02-26" });
  });
});

const page = (over: Partial<ImportedEventFields> & { notionPageId: string; title: string }): ImportedEventFields => ({ startDate: "2027-03-05", endDate: "2027-03-05", venue: "", summary: "", ...over });

describe("import depuis Notion : aperçu et idempotence", () => {
  it("classe chaque page : nouvelle, à mettre à jour, à jour, sans date, doublon", async () => {
    const repo = await new MemoryRepository({ seed: createFixtureSnapshot, now: NOW }).init();
    const existing = await repo.listEvents();
    const known = existing.find((e) => e.id === "EVT-2026-0018")!;
    expect(known.notionPageId).toBe("1f3a9c2e-7b41-4d0a-9a51-6c2f8e0d4b11");
    const items = [
      page({ notionPageId: "p-new", title: "Atelier de reliure", category: "arts-visuels" }),
      page({ notionPageId: known.notionPageId as string, title: known.title, startDate: known.startDate, endDate: known.endDate, actualAttendees: 999 }),
      page({ notionPageId: "p-nodate", title: "Sans date", startDate: null, endDate: null }),
      page({ notionPageId: "p-dup", title: "Atelier de reliure" }),
    ];
    const rows = planImport(existing, items);
    expect(rows.map((r) => r.state)).toEqual(["nouveau", "a-mettre-a-jour", "sans-date", "doublon"]);
    const preview = describeImport(rows, "Événements IFT");
    expect(preview.counts).toEqual({ nouveau: 1, "a-mettre-a-jour": 1, "a-jour": 0, "sans-date": 1, doublon: 1 });
    expect(preview.records.find((r) => r.notionPageId === known.notionPageId)?.href).toBe("/evenements/" + known.slug);
  });

  it("rapproche les titres malgré les espaces insécables, la ponctuation et les accents", async () => {
    const repo = await new MemoryRepository({ seed: createFixtureSnapshot, now: NOW }).init();
    const known = (await repo.getEvent("EVT-2026-0034"))!;
    const variant = known.title.replace(/ ?: /, "\u00a0: ").toUpperCase().replace(/[’']/g, "’");
    const rows = planImport(await repo.listEvents(), [page({ notionPageId: "p-var", title: variant, startDate: known.startDate, endDate: known.endDate })]);
    expect(rows[0].match?.id).toBe(known.id);
    expect(rows[0].state).not.toBe("nouveau");
  });

  it("n'écrit rien en aperçu, puis ajoute sans doublon, et un second import ne change plus rien", async () => {
    const repo = await new MemoryRepository({ seed: createFixtureSnapshot, now: NOW }).init();
    const before = (await repo.listEvents()).length;
    const items = [
      page({ notionPageId: "p-a", title: "Atelier de reliure", category: "arts-visuels", space: "mediatheque", venue: "Médiathèque" }),
      page({ notionPageId: "p-b", title: "Atelier de reliure" }),
      page({ notionPageId: "p-c", title: "Conférence sur les archives", startDate: "2027-04-01", endDate: "2027-04-02" }),
    ];
    planImport(await repo.listEvents(), items);
    expect((await repo.listEvents()).length).toBe(before);

    const first = await mergeImportedEvents(repo, items, NOW);
    expect(first).toEqual({ created: 2, updated: 0, unchanged: 0, skipped: 1 });
    expect((await repo.listEvents()).length).toBe(before + 2);

    const second = await mergeImportedEvents(repo, items, NOW);
    expect(second).toEqual({ created: 0, updated: 0, unchanged: 2, skipped: 1 });
    expect((await repo.listEvents()).length).toBe(before + 2);
    expect(planImport(await repo.listEvents(), items).map((r) => r.state)).toEqual(["a-jour", "doublon", "a-jour"]);
  });

  it("rattache une fiche existante sans la dupliquer, sans effacer ses données ni son lieu détaillé", async () => {
    const repo = await new MemoryRepository({ seed: createFixtureSnapshot, now: NOW }).init();
    const known = (await repo.listEvents()).find((e) => !e.notionPageId && e.venue)!;
    expect(known).toBeTruthy();
    const before = (await repo.listEvents()).length;
    const item = page({ notionPageId: "p-known", title: known.title, startDate: known.startDate, endDate: known.endDate, venue: "Salle", actualAttendees: null as unknown as undefined });
    const out = await mergeImportedEvents(repo, [item], NOW);
    expect(out).toMatchObject({ created: 0, updated: 1 });
    const after = (await repo.getEvent(known.id))!;
    expect(after.notionPageId).toBe("p-known");
    expect(after.venue).toBe(known.venue);
    expect(after.actualAttendees).toBe(known.actualAttendees);
    expect(after.summary).toBe(known.summary);
    expect((await repo.listEvents()).length).toBe(before);
    expect(await mergeImportedEvents(repo, [item], NOW)).toMatchObject({ updated: 0, unchanged: 1 });
  });

  it("journalise l'import réel et lit la base Notion via le service", async () => {
    const repo = await new MemoryRepository({ seed: createFixtureSnapshot, now: NOW }).init();
    const api = {
      users: { me: async () => ({ name: "Repères IFT", bot: { workspace_name: "IFT" } }) },
      databases: { retrieve: async () => ({ data_sources: [{ id: "ds-1" }] }) },
      dataSources: {
        retrieve: async () => ({ title: [{ plain_text: "Événements IFT" }], properties: { Nom: { type: "title" }, Date: { type: "date" } } }),
        query: async () => ({
          has_more: false,
          next_cursor: null,
          results: [
            { object: "page", id: "pg-1", properties: { Nom: { type: "title", title: [{ plain_text: "Table ronde sur l'édition" }] }, Date: { type: "date", date: { start: "2027-05-10", end: null } } } },
            { object: "page", id: "pg-2", properties: { Nom: { type: "title", title: [{ plain_text: "Brouillon" }] }, Date: { type: "date", date: null } } },
          ],
        }),
      },
    } as unknown as NotionApi;
    const service = { service: new NotionService(api), databaseId: "db-1" };
    const preview = await previewNotionImport(repo, service);
    expect(preview.dataSourceTitle).toBe("Événements IFT");
    expect(preview.counts).toMatchObject({ nouveau: 1, "sans-date": 1 });

    const out = await importEventsFromNotion(repo, service, NOW);
    expect(out).toMatchObject({ mode: "live", read: 2, created: 1, updated: 0, unchanged: 0, skipped: 1 });
    expect(out.log.detail).toBe("2 pages lues : 1 ajoutées, 0 mises à jour, 0 déjà à jour, 1 ignorées (sans date ou en double).");
    const again = await importEventsFromNotion(repo, service, NOW);
    expect(again).toMatchObject({ created: 0, unchanged: 1 });
  });
});

describe("résumé d'import", () => {
  it("annonce les fiches ajoutées et mises à jour", () => {
    expect(summarizeImport({ created: 3, updated: 2, unchanged: 4, skipped: 1 })).toBe("Import terminé : 3 fiches ajoutées, 2 mises à jour (4 déjà à jour, 1 ignorée (sans date ou en double)).");
    expect(summarizeImport({ created: 1, updated: 0, unchanged: 0, skipped: 0 })).toBe("Import terminé : 1 fiche ajoutée.");
    expect(summarizeImport({ created: 0, updated: 0, unchanged: 5, skipped: 0 })).toBe("Rien à importer : toutes les fiches de Notion sont déjà à jour.");
  });
});
