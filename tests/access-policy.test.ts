import { describe, expect, it } from "vitest";
import {
  can,
  communityAccess,
  documentAccess,
  documentVisibility,
  eventAccess,
  managerEventCreateIssue,
  managerEventUpdateIssue,
  PERMISSIONS,
  projectCommunity,
  projectEvent,
  projectStats,
  type Permission,
} from "@/lib/access/policy";
import { PUBLIC_ACTOR, ROLES, type Actor } from "@/lib/access/roles";
import { ScopedData } from "@/lib/access/scope";
import { MemoryRepository } from "@/lib/repository/memory";
import { createFixtureSnapshot } from "./fixtures";

const admin: Actor = { role: "ADMIN_IFT", userId: "USR-A", name: "Afi", email: "afi@exemple.tg", communityIds: [], accountRole: "ADMIN_IFT", pending: null };
const manager: Actor = { role: "COMMUNITY_MANAGER", userId: "USR-M", name: "Kossi", email: "kossi@exemple.tg", communityIds: ["com-lpt"], accountRole: "COMMUNITY_MANAGER", pending: null };
const visitor = PUBLIC_ACTOR;

describe("matrice des permissions", () => {
  it("réserve à ADMIN_IFT les conventions, les comptes, le journal, Notion, les bilans et les suppressions", () => {
    const adminOnly: Permission[] = ["conventions:read", "conventions:write", "users:manage", "audit:read", "notion:manage", "ai:bilan", "events:delete", "communities:write", "documents:update", "documents:delete"];
    for (const permission of adminOnly) {
      expect(can(admin, permission), permission).toBe(true);
      expect(can(manager, permission), permission).toBe(false);
      expect(can(visitor, permission), permission).toBe(false);
    }
  });

  it("n'accorde au visiteur que des lectures", () => {
    const granted = (Object.keys(PERMISSIONS) as Permission[]).filter((p) => can(visitor, p));
    expect(granted.sort()).toEqual(["ai:ask", "communities:read", "documents:read", "events:read", "export:impact", "stats:read"]);
  });

  it("donne à l'administration toutes les permissions, et ne connaît aucun autre rôle", () => {
    for (const permission of Object.keys(PERMISSIONS) as Permission[]) {
      expect(can(admin, permission), permission).toBe(true);
      for (const role of PERMISSIONS[permission]) expect(ROLES).toContain(role);
    }
  });
});

describe("communautés et événements", () => {
  it("limite un responsable à ses communautés", () => {
    expect(communityAccess(manager, { id: "com-lpt" })).toBe("manager");
    expect(communityAccess(manager, { id: "com-plume" })).toBe("forbidden");
    expect(communityAccess(admin, { id: "com-plume" })).toBe("full");
    expect(communityAccess(visitor, { id: "com-plume" })).toBe("public");
    expect(eventAccess(manager, { communityIds: ["com-lpt", "com-plume"], status: "confirme" })).toBe("manager");
    expect(eventAccess(manager, { communityIds: ["com-plume"], status: "confirme" })).toBe("forbidden");
    expect(eventAccess(manager, { communityIds: [], status: "confirme" })).toBe("forbidden");
  });

  it("cache au visiteur les fiches non publiées", () => {
    expect(eventAccess(visitor, { communityIds: [], status: "confirme" })).toBe("public");
    expect(eventAccess(visitor, { communityIds: [], status: "brouillon" })).toBe("hidden");
    expect(eventAccess(visitor, { communityIds: [], status: "a-valider" })).toBe("hidden");
  });

  it("retire les données personnelles et internes des fiches selon le rôle", async () => {
    const repo = await new MemoryRepository({ seed: createFixtureSnapshot }).init();
    const [community] = await repo.listCommunities({ q: "Pros de la Tech" });
    const withContact = { ...community, contactName: "Ama Référente", contactRole: "Présidente", partnershipStatus: "actif" as const };
    const publicCard = projectCommunity(withContact, "public");
    expect(Object.keys(publicCard).sort()).toEqual(["description", "domain", "eventsCount", "highlights", "id", "iftPartner", "links", "name", "notionPageId", "publicEmail", "slug", "themes", "website"]);
    expect(publicCard.iftPartner).toBe(false);
    expect(JSON.stringify(publicCard)).not.toContain("Ama Référente");
    expect(projectCommunity(withContact, "manager").contactName).toBe("Ama Référente");

    const event = { ...(await repo.getEvent("EVT-2026-0057"))!, participants: [{ name: "Yao Participant", organisation: "Université de Lomé" }], impactNote: "Douze projets accompagnés." };
    const publicEvent = projectEvent(event, "public");
    expect(publicEvent).toMatchObject({ notes: "", report: null, participantsCount: 1 });
    expect(publicEvent).not.toHaveProperty("participants");
    expect(publicEvent).not.toHaveProperty("budget");
    expect(publicEvent).not.toHaveProperty("impactNote");
    expect(JSON.stringify(publicEvent)).not.toMatch(/Yao Participant|Wi-Fi saturé|4200000/);

    const managerEvent = projectEvent(event, "manager");
    expect(managerEvent).toMatchObject({ participants: null, budget: null, participantsCount: 1, impactNote: "Douze projets accompagnés." });
    expect(managerEvent.notes).toContain("Wi-Fi saturé");
    expect(JSON.stringify(managerEvent)).not.toMatch(/Yao Participant|4200000/);
    expect(projectEvent(event, "full")).toBe(event);
  });

  it("encadre la saisie d'un responsable : ses communautés, pas de publication, pas de champ réservé", () => {
    const base = { title: "Atelier", communityIds: ["com-lpt"], status: "a-valider" as const };
    expect(managerEventCreateIssue(manager, base)).toBeNull();
    expect(managerEventCreateIssue(manager, { ...base, status: "confirme" })).toMatch(/publication/);
    expect(managerEventCreateIssue(manager, { ...base, communityIds: ["com-plume"] })).toMatch(/propres communautés/);
    expect(managerEventCreateIssue(manager, { ...base, communityIds: [] })).toMatch(/Rattachez/);
    expect(managerEventCreateIssue(manager, { ...base, budget: 1000 })).toMatch(/réservé/);
    expect(managerEventCreateIssue(manager, { ...base, budget: null })).toBeNull();

    const own = { communityIds: ["com-lpt", "com-plume"], status: "confirme" as const };
    expect(managerEventUpdateIssue(manager, own, { summary: "Mise à jour" })).toBeNull();
    expect(managerEventUpdateIssue(manager, own, { status: "confirme" })).toBeNull();
    expect(managerEventUpdateIssue(manager, own, { status: "annule" })).toMatch(/statut de publication/);
    expect(managerEventUpdateIssue(manager, own, { participants: [{ name: "X" }] })).toMatch(/réservé/);
    expect(managerEventUpdateIssue(manager, own, { communityIds: ["com-lpt"] })).toMatch(/propres communautés/);
    expect(managerEventUpdateIssue(manager, own, { communityIds: ["com-plume"] })).toMatch(/propres communautés|rattaché/);
    expect(managerEventUpdateIssue(manager, { communityIds: ["com-plume"], status: "confirme" }, { summary: "x" })).toMatch(/n'est pas rattaché/);
    expect(managerEventUpdateIssue(manager, { communityIds: ["com-lpt"], status: "brouillon" }, { status: "a-valider" })).toBeNull();
  });
});

describe("documents", () => {
  it("tient toute convention pour confidentielle, et « interne » par défaut", () => {
    expect(documentVisibility({ type: "convention", visibility: "public" })).toBe("confidentiel");
    expect(documentVisibility({ type: "compte-rendu" })).toBe("interne");
    expect(documentVisibility({ type: "compte-rendu", visibility: "public" })).toBe("public");
  });

  it("n'ouvre au visiteur que les documents publics, au responsable que les documents non confidentiels de ses communautés", () => {
    const publicDoc = { type: "compte-rendu" as const, visibility: "public" as const, communityId: "com-plume" };
    const internal = { type: "compte-rendu" as const, communityId: "com-lpt" };
    const secret = { type: "bilan" as const, visibility: "confidentiel" as const, communityId: "com-lpt" };
    const convention = { type: "convention" as const, visibility: "public" as const, communityId: "com-lpt" };
    expect(documentAccess(visitor, publicDoc)).toBe("public");
    expect(documentAccess(visitor, internal)).toBe("forbidden");
    expect(documentAccess(visitor, convention)).toBe("forbidden");
    expect(documentAccess(manager, internal)).toBe("manager");
    expect(documentAccess(manager, { type: "compte-rendu" }, ["com-lpt"])).toBe("manager");
    expect(documentAccess(manager, { type: "compte-rendu" }, ["com-plume"])).toBe("forbidden");
    expect(documentAccess(manager, publicDoc)).toBe("forbidden");
    expect(documentAccess(manager, secret)).toBe("forbidden");
    expect(documentAccess(manager, convention)).toBe("forbidden");
    for (const doc of [publicDoc, internal, secret, convention]) expect(documentAccess(admin, doc)).toBe("full");
  });
});

describe("lecture limitée au périmètre (ScopedData)", () => {
  const scoped = async (actor: Actor) => new ScopedData(await new MemoryRepository({ seed: createFixtureSnapshot }).init(), actor);

  it("ne renvoie aucune convention hors administration, même par les indicateurs", async () => {
    for (const actor of [manager, visitor]) {
      const data = await scoped(actor);
      expect(await data.listConventions()).toEqual([]);
      expect(await data.getConventionAlerts()).toEqual([]);
      const stats = await data.getStats("2026-12-12");
      expect(stats).not.toHaveProperty("conventionsTotal");
      expect(stats).not.toHaveProperty("conventionsSigned");
      expect(stats).not.toHaveProperty("conventionAlerts");
      expect((await data.listDocuments()).filter((d) => d.type === "convention")).toEqual([]);
    }
    const data = await scoped(admin);
    expect((await data.listConventions()).length).toBe(9);
    expect((await data.getStats("2026-12-12")).conventionsTotal).toBe(9);
  });

  it("restreint un responsable aux événements, communautés et documents de ses communautés", async () => {
    const data = await scoped(manager);
    expect((await data.listCommunities()).map((c) => c.id)).toEqual(["com-lpt"]);
    const events = await data.listEvents();
    expect(events.length).toBeGreaterThan(0);
    expect(events.every((e) => e.communityIds.includes("com-lpt"))).toBe(true);
    expect((await data.listDocuments()).map((d) => d.id).sort()).toEqual(["DOC-2026-021", "DOC-2026-034"]);
    expect(await data.findCommunity("com-plume")).toEqual({ status: "forbidden" });
    expect(await data.findEvent("EVT-2026-0102")).toEqual({ status: "forbidden" });
    expect(await data.findDocument("DOC-2026-001")).toEqual({ status: "forbidden" });
    expect(await data.findDocument("DOC-2026-012")).toEqual({ status: "forbidden" });
    expect((await data.getStats("2026-12-12")).communitiesTotal).toBe(1);
  });

  it("ne laisse pas une recherche sonder un champ masqué", async () => {
    const data = await scoped(visitor);
    // « Wi-Fi saturé » ne figure que dans les notes internes de l'événement.
    expect(await data.listEvents({ q: "Wi-Fi saturé" })).toEqual([]);
    expect((await (await scoped(admin)).listEvents({ q: "Wi-Fi saturé" })).map((e) => e.id)).toEqual(["EVT-2026-0057"]);
    expect(await data.listDocuments()).toEqual([]);
    expect(await data.findDocument("DOC-2026-021")).toEqual({ status: "forbidden" });
    expect(await data.findDocument("DOC-INCONNU")).toEqual({ status: "forbidden" });
  });

  it("réduit les indicateurs publics à la programmation et aux effectifs", async () => {
    const stats = projectStats(visitor, await (await scoped(admin)).getStats("2026-12-12") as never);
    expect(Object.keys(stats).sort()).toEqual(["attendeesTotal", "communitiesTotal", "eventsPast", "eventsTotal", "eventsUpcoming", "eventsWithAttendance"]);
  });
});
