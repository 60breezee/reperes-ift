import { createFixtureSnapshot } from "./fixtures";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { FIXTURE_COMMUNITIES, FIXTURE_DOCUMENTS, FIXTURE_EVENTS } from "./fixtures";
import { MemoryRepository } from "@/lib/repository/memory";
import { eventSchema } from "@/lib/schemas";

const NOW = () => new Date("2026-12-12T12:00:00Z");
let repo: MemoryRepository;

const baseInput = {
  title: "Café littéraire « Nouvelles voix »",
  category: "litterature" as const,
  startDate: "2027-02-10",
  endDate: "2027-02-10",
  space: "mediatheque" as const,
  venue: "Médiathèque",
  status: "planifie" as const,
  expectedAttendees: 50,
  actualAttendees: null,
  budgetFcfa: 400000,
  summary: "Rencontre avec de jeunes autrices.",
  notes: "",
  communityIds: ["com-plume"],
};

beforeEach(async () => {
  repo = await new MemoryRepository({ seed: createFixtureSnapshot, now: NOW }).init();
});

describe("jeu de test", () => {
  it("est valide au regard des schémas", () => {
    for (const e of FIXTURE_EVENTS) expect(() => eventSchema.parse(e)).not.toThrow();
    const communityIds = new Set(FIXTURE_COMMUNITIES.map((c) => c.id));
    for (const e of FIXTURE_EVENTS) for (const id of e.communityIds) expect(communityIds.has(id)).toBe(true);
    const eventIds = new Set(FIXTURE_EVENTS.map((e) => e.id));
    for (const d of FIXTURE_DOCUMENTS) if (d.eventId) expect(eventIds.has(d.eventId)).toBe(true);
  });

  it("couvre les vrais espaces et partenaires de l'IFT", () => {
    const spaces = new Set(FIXTURE_EVENTS.map((e) => e.space));
    for (const s of ["mediatheque", "scene-jimi-hope", "jardins", "salle-conference", "salle-bleue"]) expect(spaces.has(s as never)).toBe(true);
    const names = FIXTURE_COMMUNITIES.map((c) => c.name);
    for (const n of ["Notion Togo", "Les Pros de la Tech", "Association des Jeunes Nocodeurs", "Friends of Figma Lomé", "Forum Femmes et IA"]) expect(names).toContain(n);
  });
});

describe("filtres des événements", () => {
  it("filtre par espace, catégorie, statut et communauté", async () => {
    expect((await repo.listEvents({ space: "mediatheque" })).every((e) => e.space === "mediatheque")).toBe(true);
    expect((await repo.listEvents({ category: "cinema" })).map((e) => e.id)).toEqual(["EVT-2026-0146", "EVT-2026-0141", "EVT-2026-0034"]);
    expect((await repo.listEvents({ status: "annule" })).length).toBe(1);
    const lpt = await repo.listEvents({ communityId: "com-lpt" });
    expect(lpt.length).toBeGreaterThanOrEqual(3);
    expect(lpt.every((e) => e.communityIds.includes("com-lpt"))).toBe(true);
  });

  it("filtre par période (chevauchement) et par année", async () => {
    const dec = await repo.listEvents({ from: "2026-12-10", to: "2026-12-31", sort: "date-asc" });
    expect(dec.map((e) => e.id)).toContain("EVT-2026-0136"); // Festival Instant Togo, 12 décembre
    expect(dec.every((e) => e.endDate >= "2026-12-10" && e.startDate <= "2026-12-31")).toBe(true);
    expect((await repo.listEvents({ year: 2027 })).map((e) => e.id)).toEqual(["EVT-2027-0004"]);
  });

  it("contient les rendez-vous réels de l'agenda de décembre 2026, avec leur heure", async () => {
    const tech = await repo.getEvent("tech-meet-up-innover-avec-l-intelligence-artificielle");
    expect(tech).toMatchObject({ startDate: "2026-12-19", startTime: "15:00" });
    expect(await repo.getEvent("rencontre-litteraire-avec-deotanta-daona")).toMatchObject({ startTime: "15:00", space: "mediatheque" });
    expect(await repo.getEvent("cine-intouchables")).toMatchObject({ startDate: "2026-12-19", startTime: "19:00" });
  });

  it("recherche sans tenir compte des accents ni de la casse", async () => {
    const hits = await repo.listEvents({ q: "SALLE BLEUE ecriture" });
    expect(hits.map((e) => e.id)).toContain("EVT-2026-0142");
  });

  it("filtre les bilans présents ou manquants", async () => {
    const withReport = await repo.listEvents({ hasReport: true });
    expect(withReport.length).toBe(2);
  });
});

describe("CRUD", () => {
  it("crée un événement avec identifiant séquentiel et slug unique", async () => {
    const a = await repo.createEvent(baseInput);
    const b = await repo.createEvent(baseInput);
    expect(a.id).toBe("EVT-2027-0005");
    expect(b.id).toBe("EVT-2027-0006");
    expect(a.slug).toBe("cafe-litteraire-nouvelles-voix");
    expect(b.slug).toBe("cafe-litteraire-nouvelles-voix-2");
    expect(await repo.getEvent(a.slug)).toMatchObject({ id: a.id });
  });

  it("refuse une mise à jour incohérente", async () => {
    await expect(repo.updateEvent("EVT-2026-0140", { endDate: "2026-01-01" })).rejects.toThrow(/date de fin/);
    expect(await repo.updateEvent("inconnu", { title: "X" })).toBeNull();
  });

  it("supprime une communauté et nettoie les liens", async () => {
    expect(await repo.deleteCommunity("com-plume")).toBe(true);
    expect((await repo.listEvents()).some((e) => e.communityIds.includes("com-plume"))).toBe(false);
    expect((await repo.listDocuments()).some((d) => d.communityId === "com-plume")).toBe(false);
    expect(await repo.deleteCommunity("com-plume")).toBe(false);
  });

  it("calcule le nombre d'événements par communauté", async () => {
    const plume = await repo.getCommunity("collectif-plume");
    expect(plume?.eventsCount).toBe(4);
  });

  it("gère documents et journal de synchronisation", async () => {
    const doc = await repo.createDocument({ title: "Compte rendu test", type: "compte-rendu", date: "2026-12-12", rawText: "Texte." });
    expect(doc.id).toBe("DOC-2026-035");
    expect((await repo.listDocuments({ type: "convention" })).length).toBe(4);
    const log = await repo.addSyncLog({ direction: "export", target: "Test", status: "simule", itemsCount: 1, detail: "ok" });
    expect(log.id).toBe("SYNC-0005");
    expect((await repo.listSyncLogs())[0].id).toBe("SYNC-0005");
  });
});

describe("indicateurs et persistance", () => {
  it("calcule les indicateurs du tableau de bord", async () => {
    const stats = await repo.getStats("2026-12-12");
    expect(stats.eventsTotal).toBe(FIXTURE_EVENTS.filter((e) => e.status !== "a-valider").length);
    expect(stats.conventionsTotal).toBe(9);
    expect(stats.conventionAlerts).toBe(3);
    expect(stats.communitiesTotal).toBe(10);
    expect(stats.attendeesTotal).toBeGreaterThan(5000);
    expect(stats.documentedRate).toBeGreaterThan(0);
  });

  it("persiste les modifications dans le fichier JSON et les recharge", async () => {
    const dir = mkdtempSync(join(tmpdir(), "reperes-"));
    const filePath = join(dir, "data.json");
    const first = await new MemoryRepository({ seed: createFixtureSnapshot, filePath, now: NOW }).init();
    await first.updateEvent("EVT-2026-0140", { actualAttendees: 61 });
    expect(JSON.parse(readFileSync(filePath, "utf8")).events.length).toBe(FIXTURE_EVENTS.length);
    const second = await new MemoryRepository({ seed: createFixtureSnapshot, filePath, now: NOW }).init();
    expect((await second.getEvent("EVT-2026-0140"))?.actualAttendees).toBe(61);
    await second.reset();
    expect((await second.getEvent("EVT-2026-0140"))?.actualAttendees).toBeNull();
  });
});
