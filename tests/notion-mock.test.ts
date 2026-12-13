import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createNotionClient, NotionService } from "@/lib/notion/client";
import { RateLimiter } from "@/lib/notion/rate-limit";
import { exportEventToNotion, importEventsFromNotion } from "@/lib/notion/sync";
import { MemoryRepository } from "@/lib/repository/memory";
import { MOCK_DATABASE_ID, startNotionMock, type NotionMock } from "./helpers/notion-mock";

/** Export et import Notion contre un faux serveur Notion local : aucun doublon, opérations idempotentes. */
let mock: NotionMock;
const previous = process.env.NOTION_API_BASE_URL;

beforeAll(async () => {
  mock = await startNotionMock();
  process.env.NOTION_API_BASE_URL = mock.url;
});
afterAll(async () => {
  await mock.close();
  if (previous === undefined) delete process.env.NOTION_API_BASE_URL;
  else process.env.NOTION_API_BASE_URL = previous;
});

const service = () => ({ service: new NotionService(createNotionClient("cle-essai"), new RateLimiter(0, 10)), databaseId: MOCK_DATABASE_ID });
const now = () => new Date("2026-12-13T10:00:00.000Z");

describe("Notion : export et import sans doublon (faux serveur)", () => {
  it("exporter deux fois la même fiche met à jour la même page, même si l'identifiant mémorisé est perdu", async () => {
    mock.pages.clear();
    const repo = await new MemoryRepository({ now }).init();
    const [event] = await repo.listEvents();
    const first = await exportEventToNotion(repo, event.id, service(), now);
    expect(first.mode).toBe("live");
    expect(mock.pages.size).toBe(1);

    // Perte de l'identifiant mémorisé (ancienne instance, base restaurée…) : la page est retrouvée par « ID Repères ».
    await repo.updateEvent(event.id, { notionPageId: null });
    const second = await exportEventToNotion(repo, event.id, service(), now);
    expect(second.pageId).toBe(first.pageId);
    expect(mock.pages.size).toBe(1);

    const third = await exportEventToNotion(repo, event.id, service(), now);
    expect(third.pageId).toBe(first.pageId);
    expect(mock.pages.size).toBe(1);
  });

  it("importer deux fois ne crée aucune fiche en double", async () => {
    mock.pages.clear();
    const repo = await new MemoryRepository({ now }).init();
    const before = (await repo.listEvents()).length;
    mock.addPage({
      Nom: { title: [{ text: { content: "Atelier essai import" } }] },
      Date: { date: { start: "2027-01-20" } },
      Résumé: { rich_text: [{ text: { content: "Fiche saisie dans Notion." } }] },
    });
    const a = await importEventsFromNotion(repo, service(), now);
    expect(a.created).toBe(1);
    const b = await importEventsFromNotion(repo, service(), now);
    expect(b.created).toBe(0);
    expect(b.unchanged + b.updated).toBe(1);
    expect((await repo.listEvents()).length).toBe(before + 1);
  });

  it("une fiche exportée puis relue n'est pas réimportée comme nouvelle", async () => {
    mock.pages.clear();
    const repo = await new MemoryRepository({ now }).init();
    const [event] = await repo.listEvents();
    await exportEventToNotion(repo, event.id, service(), now);
    const before = (await repo.listEvents()).length;
    const r = await importEventsFromNotion(repo, service(), now);
    expect(r.created).toBe(0);
    expect((await repo.listEvents()).length).toBe(before);
  });
});
