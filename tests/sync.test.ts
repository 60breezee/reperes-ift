import { createFixtureSnapshot } from "./fixtures";
import { describe, expect, it } from "vitest";
import { exportEventToNotion, importEventsFromNotion, mergeImportedEvents, NotFoundError } from "@/lib/notion/sync";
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
    expect(result).toEqual({ created: 1, updated: 1, skipped: 1 });
    expect((await repo.getEvent("EVT-2026-0018"))?.actualAttendees).toBe(730);
    const created = (await repo.listEvents({ q: "violoncelle" }))[0];
    expect(created).toMatchObject({ status: "a-valider", space: "salle-conference", notionPageId: "new-1", endDate: "2027-02-26" });
  });
});
