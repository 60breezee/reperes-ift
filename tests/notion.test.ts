import { APIErrorCode, APIResponseError } from "@notionhq/client";
import { describe, expect, it, vi } from "vitest";
import { chunkBlocks, eventToNotionBlocks, previewBlocks, richText } from "@/lib/notion/blocks";
import { NotionService, normalizeNotionId, type NotionApi } from "@/lib/notion/client";
import { eventToNotionProperties, notionPageToEventFields, resolvePropertyMapping, type NotionSchema } from "@/lib/notion/mapping";
import { RateLimiter } from "@/lib/notion/rate-limit";
import { FIXTURE_COMMUNITIES, FIXTURE_EVENTS } from "./fixtures";

const withReport = FIXTURE_EVENTS.find((e) => e.id === "EVT-2026-0034")!;

const schema: NotionSchema = {
  Nom: { type: "title" },
  Date: { type: "date" },
  "Catégorie": { type: "select", select: { options: [] } },
  Statut: { type: "status", status: { options: [{ name: "Archivé" }, { name: "Planifié" }] } },
  Espace: { type: "select", select: { options: [] } },
  Participants: { type: "number" },
  "Public attendu": { type: "number" },
  "ID Repères": { type: "rich_text" },
  Budget: { type: "rich_text" }, // type incompatible : ignoré
};

describe("constructeur de blocs Notion", () => {
  it("découpe le texte à 2 000 caractères", () => {
    const parts = richText("a".repeat(4500));
    expect(parts.map((p) => p.text.content.length)).toEqual([2000, 2000, 500]);
  });

  it("produit des blocs structurés pour un bilan", () => {
    const blocks = eventToNotionBlocks(withReport, FIXTURE_COMMUNITIES);
    const types = new Set(blocks.map((b) => (b as { type: string }).type));
    for (const t of ["callout", "heading_2", "heading_3", "bulleted_list_item", "divider", "paragraph"]) expect(types.has(t)).toBe(true);
    const preview = previewBlocks(blocks);
    expect(preview.some((p) => p.text === "Bilan de l'événement")).toBe(true);
    expect(preview.some((p) => p.text.includes("Ciné-Club de Lomé"))).toBe(true);
    expect(preview.some((p) => p.text.startsWith("Entrées cumulées : 1 834"))).toBe(true);
  });

  it("signale un bilan manquant", () => {
    const blocks = previewBlocks(eventToNotionBlocks(FIXTURE_EVENTS.find((e) => !e.report)!, []));
    expect(blocks.at(-1)?.text).toMatch(/pas encore été rédigé/);
  });

  it("regroupe les blocs par lots de 100", () => {
    expect(chunkBlocks(Array.from({ length: 230 }, (_, i) => i)).map((c) => c.length)).toEqual([100, 100, 30]);
  });
});

describe("correspondance des propriétés", () => {
  it("associe les propriétés françaises et ignore les types incompatibles", () => {
    const m = Object.fromEntries(resolvePropertyMapping(schema).map((x) => [x.field, x.notionName]));
    expect(m).toMatchObject({ title: "Nom", date: "Date", category: "Catégorie", status: "Statut", space: "Espace", actual: "Participants", reference: "ID Repères" });
    expect(m.budget).toBeNull();
  });

  it("n'écrit un statut que si l'option existe dans Notion", () => {
    const archived = eventToNotionProperties(withReport, schema);
    expect(archived.Statut).toEqual({ status: { name: "Archivé" } });
    expect(archived.Espace).toEqual({ select: { name: "Salle de conférence" } });
    expect(archived.Date).toEqual({ date: { start: "2026-03-18", end: "2026-03-22" } });
    const draft = eventToNotionProperties({ ...withReport, status: "brouillon" }, schema);
    expect(draft.Statut).toBeUndefined();
  });

  it("relit une page Notion", () => {
    const fields = notionPageToEventFields(
      {
        id: "page-1",
        properties: {
          Nom: { type: "title", title: [{ plain_text: "Concert classique" }] },
          Date: { type: "date", date: { start: "2027-02-26", end: null } },
          "Catégorie": { type: "select", select: { name: "Musique" } },
          Statut: { type: "status", status: { name: "Planifié" } },
          Espace: { type: "select", select: { name: "Salle de conférence" } },
          Participants: { type: "number", number: null },
          "Public attendu": { type: "number", number: 220 },
          "ID Repères": { type: "rich_text", rich_text: [] },
        },
      },
      schema,
    );
    expect(fields).toMatchObject({
      title: "Concert classique",
      startDate: "2027-02-26",
      endDate: "2027-02-26",
      category: "musique",
      status: "planifie",
      space: "salle-conference",
      expectedAttendees: 220,
      actualAttendees: null,
    });
  });

  it("normalise un identifiant ou une URL Notion", () => {
    expect(normalizeNotionId("https://www.notion.so/ift/Evenements-1f3a9c2e7b414d0a9a516c2f8e0d4b11?v=abc")).toBe(
      "1f3a9c2e-7b41-4d0a-9a51-6c2f8e0d4b11",
    );
  });
});

function fakeApi() {
  const api = {
    users: { me: vi.fn(async () => ({ name: "Repères", bot: { workspace_name: "IFT" } })) },
    databases: { retrieve: vi.fn(async () => ({ data_sources: [{ id: "ds-1", name: "Événements" }] })) },
    dataSources: {
      retrieve: vi.fn(async () => ({ properties: schema, title: [{ plain_text: "Événements" }] })),
      query: vi.fn(async ({ start_cursor }: { start_cursor?: string }) =>
        start_cursor
          ? { results: [{ object: "page", id: "p2", properties: {} }], has_more: false, next_cursor: null }
          : { results: [{ object: "page", id: "p1", properties: {} }], has_more: true, next_cursor: "c2" },
      ),
    },
    pages: {
      create: vi.fn(async () => ({ id: "new-page", url: "https://notion.so/new-page" })),
      update: vi.fn(async () => {
        throw new APIResponseError({ code: APIErrorCode.ObjectNotFound, status: 404, message: "absent", headers: new Headers(), rawBodyText: "{}", additional_data: undefined, request_id: undefined });
      }),
    },
    blocks: {
      children: { append: vi.fn(async () => ({})), list: vi.fn(async () => ({ results: [], has_more: false, next_cursor: null })) },
      delete: vi.fn(async () => ({})),
    },
  };
  return api;
}

const fastLimiter = () => new RateLimiter(0, 3);

describe("service Notion (API 2025-09-03)", () => {
  it("résout la data source une seule fois puis la met en cache", async () => {
    const api = fakeApi();
    const service = new NotionService(api as unknown as NotionApi, fastLimiter());
    expect(await service.resolveDataSourceId("1f3a9c2e7b414d0a9a516c2f8e0d4b11")).toBe("ds-1");
    expect(await service.resolveDataSourceId("1f3a9c2e-7b41-4d0a-9a51-6c2f8e0d4b11")).toBe("ds-1");
    expect(api.databases.retrieve).toHaveBeenCalledTimes(1);
  });

  it("parcourt toutes les pages avec le curseur", async () => {
    const api = fakeApi();
    const service = new NotionService(api as unknown as NotionApi, fastLimiter());
    const pages = await service.queryAll("ds-1");
    expect(pages.map((p) => p.id)).toEqual(["p1", "p2"]);
    expect(api.dataSources.query).toHaveBeenLastCalledWith({ data_source_id: "ds-1", page_size: 100, start_cursor: "c2" });
  });

  it("recrée la page si elle a été supprimée dans Notion", async () => {
    const api = fakeApi();
    const service = new NotionService(api as unknown as NotionApi, fastLimiter());
    const result = await service.exportEvent({ ...withReport, notionPageId: "old" }, FIXTURE_COMMUNITIES, "db");
    expect(result).toMatchObject({ pageId: "new-page", created: true });
    const args = (api.pages.create.mock.calls as unknown as [{ parent: unknown; children: unknown[] }][])[0][0];
    expect(args.parent).toEqual({ type: "data_source_id", data_source_id: "ds-1" });
    expect(args.children.length).toBe(result.blocksCount);
  });

  it("teste la connexion et renvoie la correspondance des propriétés", async () => {
    const service = new NotionService(fakeApi() as unknown as NotionApi, fastLimiter());
    const report = await service.testConnection("db");
    expect(report).toMatchObject({ workspaceName: "IFT", dataSourceId: "ds-1", dataSourceTitle: "Événements" });
  });
});

describe("limiteur de débit", () => {
  it("espace les appels d'au moins 340 ms (3 requêtes/s)", async () => {
    vi.useFakeTimers({ now: 0 });
    try {
      const limiter = new RateLimiter(340, 3);
      const pending = Promise.all([1, 2, 3, 4].map(() => limiter.schedule(async () => Date.now())));
      await vi.runAllTimersAsync();
      expect(await pending).toEqual([0, 340, 680, 1020]);
    } finally {
      vi.useRealTimers();
    }
  });
});
