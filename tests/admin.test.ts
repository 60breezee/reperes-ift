import { beforeEach, describe, expect, it, vi } from "vitest";

// Les routes sont exercées avec la session d'un vrai compte ADMIN_IFT (les refus sont testés dans rbac.test.ts).
vi.mock("next/headers", async () => (await import("./helpers/session")).nextHeadersMock);
import { ADMIN_ASK_ACCESS, askArchives as askScoped, extractDocument } from "@/lib/ai/service";
import { computeImpact } from "@/lib/impact";
import { MemoryRepository } from "@/lib/repository/memory";
import { actAs, auditTrail, createAccount, params, request, resetWorld } from "./helpers/session";

/** Recherche avec l'accès de l'administration : conventions comprises. */
const askArchives = (repo: MemoryRepository, question: string) => askScoped(repo, question, ADMIN_ASK_ACCESS);

const NOW = () => new Date("2026-12-12T10:00:00.000Z");
let repo: MemoryRepository;

beforeEach(async () => {
  repo = await new MemoryRepository({ now: NOW }).init();
});

describe("données initiales du portail", () => {
  it("ne contient ni convention, ni compte rendu, ni participant", async () => {
    const stats = await repo.getStats("2026-12-12");
    expect(stats).toMatchObject({ communitiesTotal: 7, conventionsTotal: 0, reportsTotal: 0, attendeesTotal: 0, eventsWithAttendance: 0, eventsDocumented: 0, documentedRate: 0 });
    expect(stats.eventsTotal).toBeGreaterThan(0);
    expect((await askArchives(repo, "Où en sont les conventions ?")).answer).toMatch(/Aucune convention n'est enregistrée/);
    expect((await askArchives(repo, "Combien d'événements sont documentés par un compte rendu ?")).answer).toMatch(/Aucun compte rendu n'est archivé/);
  });
});

describe("conventions", () => {
  it("enregistre, met à jour en un clic et retire une convention", async () => {
    const c = await repo.createConvention({ communityId: "com-lpt", title: "Convention de partenariat 2027", signedAt: "2026-12-01", endDate: "2027-01-20", status: "signee", summary: "Accueil des rencontres mensuelles." });
    expect(c.id).toBe("CONV-2026-001");
    expect((await repo.listConventions({ status: "signee" })).map((x) => x.id)).toEqual([c.id]);
    const alerts = await repo.getConventionAlerts({ today: "2026-12-12" });
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({ conventionId: c.id, communityName: "Les Pros de la Tech", daysLeft: 39 });
    expect((await repo.updateConvention(c.id, { status: "a-renouveler" }))?.status).toBe("a-renouveler");
    expect((await repo.getStats("2026-12-12")).conventionsTotal).toBe(1);
    expect(await repo.deleteConvention(c.id)).toBe(true);
    expect(await repo.listConventions()).toEqual([]);
  });

  it("refuse une communauté inconnue ou une échéance antérieure à la signature", async () => {
    await expect(repo.createConvention({ communityId: "inconnue", title: "Test convention", status: "signee" })).rejects.toThrow(/introuvable/);
    await expect(repo.createConvention({ communityId: "com-lpt", title: "Test convention", status: "signee", signedAt: "2027-01-01", endDate: "2026-01-01" })).rejects.toThrow();
  });

  it("est indexée par la Mémoire IA", async () => {
    await repo.createConvention({ communityId: "com-notion-togo", title: "Convention ateliers Notion", status: "en-cours" });
    const r = await askArchives(repo, "Où en sont les conventions ?");
    expect(r.answer).toMatch(/1 convention est suivie/);
    expect(r.answer).toContain("Convention ateliers Notion");
    expect(r.citations[0]).toMatchObject({ type: "convention", href: "/conventions#CONV-2026-001" });
  });
});

describe("événements, participants et impact", () => {
  it("crée un événement puis relève participants et note d'impact", async () => {
    const before = await repo.getStats("2026-12-12");
    const e = await repo.createEvent({
      title: "Atelier de prototypage",
      category: "numerique",
      startDate: "2026-12-05",
      endDate: "2026-12-05",
      space: "salle-conference",
      venue: "",
      status: "termine",
      summary: "",
      notes: "",
      communityIds: ["com-lpt"],
    });
    expect((await repo.getStats("2026-12-12")).eventsTotal).toBe(before.eventsTotal + 1);
    await repo.updateEvent(e.id, { actualAttendees: 120, impactNote: "Trois projets étudiants accompagnés." });
    const stats = await repo.getStats("2026-12-12");
    expect(stats).toMatchObject({ attendeesTotal: 120, eventsWithAttendance: 1 });
    const impact = computeImpact(await repo.listEvents(), await repo.listCommunities(), await repo.listDocuments());
    expect(impact.notes.map((n) => n.title)).toEqual(["Atelier de prototypage"]);
    expect(impact.byCommunity.find((r) => r.id === "com-lpt")).toMatchObject({ attendees: 120, measured: 1 });
    expect((await askArchives(repo, "Combien de participants cumulés ?")).answer).toMatch(/120 participants/);
  });

  it("compte les événements documentés par un compte rendu déposé", async () => {
    const [event] = await repo.listEvents({ sort: "date-asc" });
    const out = await extractDocument(repo, {
      text: "Compte rendu de la séance : quarante jeunes développeurs ont présenté leurs projets et échangé avec les mentors de la communauté.",
      title: "Compte rendu de séance",
      documentType: "compte-rendu",
      eventId: event.id,
      save: true,
    });
    expect(out.document).toMatchObject({ type: "compte-rendu", eventId: event.id });
    expect(out.createdEvent).toBeNull();
    const stats = await repo.getStats("2026-12-12");
    expect(stats).toMatchObject({ reportsTotal: 1, eventsDocumented: 1 });
    expect(stats.documentedRate).toBe(Math.round(100 / stats.eventsTotal));
    const r = await askArchives(repo, "Combien d'événements sont documentés par un compte rendu ?");
    expect(r.answer).toMatch(/1 compte rendu archivé : 1 événement sur/);
    expect(r.citations.map((c) => c.type)).toEqual(["indicateur", "document"]);
  });
});

describe("communautés", () => {
  it("ajoute une communauté avec un lien facultatif", async () => {
    const c = await repo.createCommunity({ name: "Développeurs de Kara", domain: "Communauté tech", description: "Rencontres mensuelles.", website: "https://example.org" });
    expect(c).toMatchObject({ slug: "developpeurs-de-kara", eventsCount: 0, website: "https://example.org" });
    expect((await repo.getStats()).communitiesTotal).toBe(8);
  });
});

describe("API REST des conventions", () => {
  it("crée, met à jour et supprime une convention via les routes", async () => {
    const world = await resetWorld({ seed: "portail" });
    const admin = await createAccount(world, "ADMIN_IFT");
    actAs(admin);
    const list = await import("@/app/api/conventions/route");
    const item = await import("@/app/api/conventions/[id]/route");
    const send = (path: string, method: string, body?: unknown) => request(path, { method, body }, admin);

    const bad = await list.POST(send("/api/conventions", "POST", { communityId: "com-lpt", title: "x", status: "signee" }));
    expect(bad.status).toBe(400);

    const created = await list.POST(send("/api/conventions", "POST", { communityId: "com-lpt", title: "Convention API", status: "en-cours" }));
    expect(created.status).toBe(201);
    const { convention } = await created.json();
    const ctx = params({ id: convention.id as string });

    const patched = await item.PATCH(send(`/api/conventions/${convention.id}`, "PATCH", { status: "signee" }), ctx);
    expect((await patched.json()).convention.status).toBe("signee");

    const listed = await list.GET(send("/api/conventions?status=signee", "GET"));
    expect((await listed.json()).total).toBe(1);

    expect((await item.DELETE(send(`/api/conventions/${convention.id}`, "DELETE"), ctx)).status).toBe(200);
    expect((await item.GET(send(`/api/conventions/${convention.id}`, "GET"), ctx)).status).toBe(404);
    const trail = (await auditTrail(world, { userId: admin.id })).map((e) => e.action);
    expect(trail).toEqual(expect.arrayContaining(["convention.create", "convention.update", "convention.list", "convention.delete"]));
  });
});
