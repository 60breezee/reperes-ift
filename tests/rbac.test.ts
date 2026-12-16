import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", async () => (await import("./helpers/session")).nextHeadersMock);

import * as aiAsk from "@/app/api/ai/ask/route";
import * as aiBilan from "@/app/api/ai/bilan/route";
import * as aiExtract from "@/app/api/ai/extract/route";
import * as alerts from "@/app/api/alerts/conventions/route";
import * as auditRoute from "@/app/api/audit/route";
import * as consentRoute from "@/app/api/auth/consent/route";
import * as loginRoute from "@/app/api/auth/login/route";
import * as logoutRoute from "@/app/api/auth/logout/route";
import * as passwordRoute from "@/app/api/auth/password/route";
import * as sessionRoute from "@/app/api/auth/session/route";
import * as communities from "@/app/api/communities/route";
import * as community from "@/app/api/communities/[id]/route";
import * as conventions from "@/app/api/conventions/route";
import * as convention from "@/app/api/conventions/[id]/route";
import * as conventionPropose from "@/app/api/conventions/propose/route";
import * as documents from "@/app/api/documents/route";
import * as document from "@/app/api/documents/[id]/route";
import * as extractText from "@/app/api/documents/extract-text/route";
import * as events from "@/app/api/events/route";
import * as event from "@/app/api/events/[id]/route";
import * as notionConnect from "@/app/api/notion/connect/route";
import * as notionExport from "@/app/api/notion/export/route";
import * as notionImport from "@/app/api/notion/import/route";
import * as notionPreview from "@/app/api/notion/preview/route";
import * as notionRecords from "@/app/api/notion/records/route";
import * as notionStatus from "@/app/api/notion/status/route";
import * as stats from "@/app/api/stats/route";
import * as users from "@/app/api/users/route";
import * as user from "@/app/api/users/[id]/route";
import * as agenda from "@/app/agenda.ics/route";
import * as impactCsv from "@/app/impact.csv/route";
import { CONVENTIONS_RESERVED } from "@/lib/ai/service";
import { actAs, auditTrail, createAccount, params, request, resetWorld, sessionCookie, type Account, type World } from "./helpers/session";

/**
 * Contrôle d'accès par rôle, vérifié sur les routes elles-mêmes (aucune garde simulée) :
 * chaque requête porte le cookie de session et le jeton CSRF d'un vrai compte, créé puis activé
 * par le parcours normal (connexion, consentement, mot de passe personnel).
 */
const NOW = () => new Date("2026-12-16T09:00:00.000Z");
let world: World;
let admin: Account;
let manager: Account;

type Init = Parameters<typeof request>[1];
/** Requête émise par ce compte (ou par un visiteur si `null`). */
function as(account: Account | null, path: string, init?: Init) {
  actAs(account);
  return request(path, init, account);
}
const id = (value: string) => params({ id: value });

const CONVENTION_MARKERS = ["CONV-2026", "Convention de partenariat", "Mise à disposition d'espaces et co-organisation", "a-renouveler", "450 000 FCFA"];
function expectNoConventionData(payload: unknown) {
  const raw = typeof payload === "string" ? payload : JSON.stringify(payload);
  for (const marker of CONVENTION_MARKERS) expect(raw).not.toContain(marker);
}

beforeEach(async () => {
  // Horloge figée : les sessions, le journal et « aujourd'hui » sont datés du même instant.
  vi.useFakeTimers({ toFake: ["Date"], now: NOW() });
  process.env.REPERES_RATE_LIMIT = "off";
  delete process.env.ADMIN_EMAIL;
  delete process.env.ADMIN_INITIAL_PASSWORD;
  world = await resetWorld({ now: NOW });
  admin = await createAccount(world, "ADMIN_IFT");
  manager = await createAccount(world, "COMMUNITY_MANAGER", ["com-lpt"]);
  // Données personnelles et diffusion utilisées par les scénarios.
  await world.repo.updateCommunity("com-lpt", { contactName: "Ama Koffi", contactEmail: "ama.koffi@exemple.tg" });
  await world.repo.updateEvent("EVT-2026-0057", { participants: [{ name: "Yao Agbeko", organisation: "Université de Lomé" }, { name: "Essi Lawson" }] });
  await world.repo.updateDocument("DOC-2026-034", { visibility: "public" });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("1. Un visiteur ne peut pas lire les conventions", () => {
  it("reçoit 401 sur la liste, la fiche, les échéances et toute écriture", async () => {
    const refused = [
      await conventions.GET(as(null, "/api/conventions")),
      await convention.GET(as(null, "/api/conventions/CONV-2026-001"), id("CONV-2026-001")),
      await alerts.GET(as(null, "/api/alerts/conventions")),
      await conventions.POST(as(null, "/api/conventions", { method: "POST", body: { communityId: "com-lpt", title: "Convention fantôme", status: "signee" } })),
      await convention.PATCH(as(null, "/api/conventions/CONV-2026-001", { method: "PATCH", body: { status: "expiree" } }), id("CONV-2026-001")),
      await convention.DELETE(as(null, "/api/conventions/CONV-2026-001", { method: "DELETE" }), id("CONV-2026-001")),
      await conventionPropose.POST(as(null, "/api/conventions/propose", { method: "POST", body: { text: "x".repeat(80) } })),
    ];
    for (const res of refused) {
      expect(res.status).toBe(401);
      const body = await res.json();
      expect(body).toEqual({ error: expect.stringMatching(/Connectez-vous/), code: "AUTH_REQUIRED" });
      expectNoConventionData(body);
    }
    expect(await world.repo.listConventions()).toHaveLength(9);
    // Une convention inexistante répond comme une convention existante : rien ne révèle les identifiants.
    expect((await convention.GET(as(null, "/api/conventions/CONV-INCONNUE"), id("CONV-INCONNUE"))).status).toBe(401);
  });

  it("ne trouve aucune trace des conventions dans les routes publiques", async () => {
    const payloads = [
      await (await stats.GET(as(null, "/api/stats"))).json(),
      await (await communities.GET(as(null, "/api/communities"))).json(),
      await (await community.GET(as(null, "/api/communities/com-lpt"), id("com-lpt"))).json(),
      await (await events.GET(as(null, "/api/events"))).json(),
      await (await documents.GET(as(null, "/api/documents"))).json(),
      await (await impactCsv.GET(as(null, "/impact.csv"))).text(),
      await (await agenda.GET(as(null, "/agenda.ics"))).text(),
    ];
    for (const payload of payloads) expectNoConventionData(payload);
    const { stats: publicStats } = payloads[0] as { stats: Record<string, unknown> };
    expect(Object.keys(publicStats).sort()).toEqual(["attendeesTotal", "communitiesTotal", "eventsPast", "eventsTotal", "eventsUpcoming", "eventsWithAttendance"]);
  });
});

describe("2. Un responsable de communauté ne peut pas lire les conventions", () => {
  it("reçoit 403 sur la liste, la fiche, les échéances et toute écriture, même pour sa propre communauté", async () => {
    const refused = [
      await conventions.GET(as(manager, "/api/conventions")),
      await conventions.GET(as(manager, "/api/conventions?communityId=com-lpt")),
      await convention.GET(as(manager, "/api/conventions/CONV-2026-001"), id("CONV-2026-001")),
      await alerts.GET(as(manager, "/api/alerts/conventions")),
      await conventions.POST(as(manager, "/api/conventions", { method: "POST", body: { communityId: "com-lpt", title: "Convention fantôme", status: "signee" } })),
      await convention.PATCH(as(manager, "/api/conventions/CONV-2026-001", { method: "PATCH", body: { status: "expiree" } }), id("CONV-2026-001")),
      await convention.DELETE(as(manager, "/api/conventions/CONV-2026-001", { method: "DELETE" }), id("CONV-2026-001")),
      await conventionPropose.POST(as(manager, "/api/conventions/propose", { method: "POST", body: { text: "x".repeat(80) } })),
    ];
    for (const res of refused) {
      expect(res.status).toBe(403);
      const body = await res.json();
      expect(body).toEqual({ error: "Cette action est réservée à l'administration de l'IFT.", code: "FORBIDDEN" });
    }
    expect((await world.repo.getConvention("CONV-2026-001"))?.status).toBe("signee");
    const denied = await auditTrail(world, { userId: manager.id, outcome: "refuse" });
    expect(denied.map((e) => e.action).sort()).toEqual(
      ["convention.alerts", "convention.create", "convention.delete", "convention.list", "convention.list", "convention.propose", "convention.read", "convention.update"].sort(),
    );
    expect(denied.every((e) => e.role === "COMMUNITY_MANAGER")).toBe(true);
  });

  it("ne voit ni convention, ni document de convention, ni chiffre de convention dans ses propres vues", async () => {
    const payloads = [
      await (await stats.GET(as(manager, "/api/stats"))).json(),
      await (await community.GET(as(manager, "/api/communities/com-lpt"), id("com-lpt"))).json(),
      await (await documents.GET(as(manager, "/api/documents"))).json(),
      await (await documents.GET(as(manager, "/api/documents?type=convention"))).json(),
      await (await impactCsv.GET(as(manager, "/impact.csv"))).text(),
    ];
    for (const payload of payloads) expectNoConventionData(payload);
    const scoped = (payloads[0] as { stats: Record<string, unknown> }).stats;
    expect(scoped).not.toHaveProperty("conventionsTotal");
    expect(scoped).not.toHaveProperty("conventionsSigned");
    expect(scoped).not.toHaveProperty("conventionAlerts");
    // DOC-2026-001 est la convention de sa communauté : confidentielle, donc refusée.
    const res = await document.GET(as(manager, "/api/documents/DOC-2026-001"), id("DOC-2026-001"));
    expect(res.status).toBe(403);
    expectNoConventionData(await res.json());
  });
});

describe("3. Un responsable ne peut pas consulter une autre communauté", () => {
  it("lit sa communauté, reçoit 403 pour une autre", async () => {
    const own = await community.GET(as(manager, "/api/communities/com-lpt"), id("com-lpt"));
    expect(own.status).toBe(200);
    expect((await own.json()).community).toMatchObject({ id: "com-lpt", contactName: "Ama Koffi", contactEmail: "ama.koffi@exemple.tg" });

    for (const key of ["com-plume", "collectif-plume"]) {
      const res = await community.GET(as(manager, `/api/communities/${key}`), id(key));
      if (key === "com-plume") expect(res.status).toBe(403);
      else expect([403, 404]).toContain(res.status);
      expect(JSON.stringify(await res.json())).not.toMatch(/Plume/);
    }
    const list = (await (await communities.GET(as(manager, "/api/communities"))).json()).communities as { id: string }[];
    expect(list.map((c) => c.id)).toEqual(["com-lpt"]);
    const denied = await auditTrail(world, { userId: manager.id, action: "community.read", outcome: "refuse" });
    expect(denied.at(-1)).toMatchObject({ role: "COMMUNITY_MANAGER", resourceType: "community", resourceId: "com-plume" });
  });

  it("ne lit ni les événements, ni les documents, ni les chiffres d'une autre communauté", async () => {
    const list = (await (await events.GET(as(manager, "/api/events"))).json()).events as { id: string; communityIds: string[] }[];
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((e) => e.communityIds.includes("com-lpt"))).toBe(true);
    // Un filtre sur une autre communauté ne contourne pas le périmètre.
    expect((await (await events.GET(as(manager, "/api/events?communityId=com-plume"))).json()).events).toEqual([]);
    expect((await event.GET(as(manager, "/api/events/EVT-2026-0102"), id("EVT-2026-0102"))).status).toBe(403);
    expect((await document.GET(as(manager, "/api/documents/DOC-2026-012"), id("DOC-2026-012"))).status).toBe(403);

    const mine = (await (await stats.GET(as(manager, "/api/stats"))).json()).stats;
    const all = (await (await stats.GET(as(admin, "/api/stats"))).json()).stats;
    expect(mine.communitiesTotal).toBe(1);
    expect(mine.eventsTotal).toBe(list.length);
    expect(mine.eventsTotal).toBeLessThan(all.eventsTotal);
  });

  it("ne modifie ni l'événement d'une autre communauté, ni une communauté, et ne publie pas", async () => {
    const other = await event.PATCH(as(manager, "/api/events/EVT-2026-0102", { method: "PATCH", body: { summary: "Détourné" } }), id("EVT-2026-0102"));
    expect(other.status).toBe(403);
    expect((await world.repo.getEvent("EVT-2026-0102"))?.summary).not.toBe("Détourné");
    expect((await community.PATCH(as(manager, "/api/communities/com-lpt", { method: "PATCH", body: { memberCount: 1 } }), id("com-lpt"))).status).toBe(403);
    expect((await event.DELETE(as(manager, "/api/events/EVT-2026-0057", { method: "DELETE" }), id("EVT-2026-0057"))).status).toBe(403);

    const draft = { title: "Atelier de la communauté", category: "numerique", startDate: "2027-02-06", endDate: "2027-02-06", space: "salle-conference", venue: "", summary: "", notes: "", communityIds: ["com-lpt"] };
    expect((await events.POST(as(manager, "/api/events", { method: "POST", body: { ...draft, status: "confirme" } }))).status).toBe(403);
    expect((await events.POST(as(manager, "/api/events", { method: "POST", body: { ...draft, status: "a-valider", communityIds: ["com-plume"] } }))).status).toBe(403);
    // Le budget et la liste nominative sont des champs réservés à l'administration.
    expect((await events.POST(as(manager, "/api/events", { method: "POST", body: { ...draft, status: "a-valider", budget: 900000 } }))).status).toBe(403);
    const created = await events.POST(as(manager, "/api/events", { method: "POST", body: { ...draft, status: "a-valider" } }));
    expect(created.status).toBe(201);
    const made = (await created.json()).event as { id: string };
    expect((await event.PATCH(as(manager, `/api/events/${made.id}`, { method: "PATCH", body: { budget: 900000 } }), id(made.id))).status).toBe(403);
    expect((await event.PATCH(as(manager, `/api/events/${made.id}`, { method: "PATCH", body: { participants: [{ name: "Kodjo Mensah" }], participantsConsent: true } }), id(made.id))).status).toBe(403);
    // Rattacher sa fiche à une autre communauté pour en sortir, ou la publier, est refusé.
    expect((await event.PATCH(as(manager, `/api/events/${made.id}`, { method: "PATCH", body: { status: "confirme" } }), id(made.id))).status).toBe(403);
    expect((await event.PATCH(as(manager, `/api/events/${made.id}`, { method: "PATCH", body: { communityIds: ["com-plume"] } }), id(made.id))).status).toBe(403);
    expect((await event.PATCH(as(manager, `/api/events/${made.id}`, { method: "PATCH", body: { summary: "Programme précisé." } }), id(made.id))).status).toBe(200);
  });

  it("ne reçoit ni budget ni liste nominative, même pour ses propres événements", async () => {
    const res = await event.GET(as(manager, "/api/events/EVT-2026-0057"), id("EVT-2026-0057"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.event).toMatchObject({ id: "EVT-2026-0057", budget: null, participants: null, participantsCount: 2 });
    expect(JSON.stringify(body)).not.toMatch(/Yao Agbeko|4200000/);
  });
});

describe("4. Un visiteur ne peut pas consulter les documents privés", () => {
  it("ne liste et ne lit que les documents explicitement publics", async () => {
    const list = await (await documents.GET(as(null, "/api/documents"))).json();
    expect(list.documents.map((d: { id: string }) => d.id)).toEqual(["DOC-2026-034"]);
    expect((await document.GET(as(null, "/api/documents/DOC-2026-034"), id("DOC-2026-034"))).status).toBe(200);

    for (const key of ["DOC-2026-001", "DOC-2025-014", "DOC-2026-021", "DOC-2026-030", "DOC-2026-012"]) {
      const res = await document.GET(as(null, `/api/documents/${key}`), id(key));
      expect(res.status).toBe(401);
      const raw = JSON.stringify(await res.json());
      expect(raw).not.toMatch(/rawText|Article|Participants|Décisions/);
    }
    // Les filtres ne font pas ressortir un document privé.
    for (const query of ["?type=convention", "?q=convention", "?communityId=com-lpt", "?eventId=EVT-2026-0057"]) {
      const scoped = await (await documents.GET(as(null, `/api/documents${query}`))).json();
      expect(scoped.documents.every((d: { id: string }) => d.id === "DOC-2026-034")).toBe(true);
    }
  });

  it("ne peut ni déposer, ni modifier, ni supprimer, ni faire analyser un document", async () => {
    const refused = [
      await documents.POST(as(null, "/api/documents", { method: "POST", body: { title: "Dépôt anonyme", type: "fiche", date: "2026-12-01", rawText: "Texte" } })),
      await document.PATCH(as(null, "/api/documents/DOC-2026-021", { method: "PATCH", body: { visibility: "public" } }), id("DOC-2026-021")),
      await document.DELETE(as(null, "/api/documents/DOC-2026-021", { method: "DELETE" }), id("DOC-2026-021")),
      await aiExtract.POST(as(null, "/api/ai/extract", { method: "POST", body: { documentId: "DOC-2026-001" } })),
      await extractText.POST(as(null, "/api/documents/extract-text", { method: "POST", body: {} })),
    ];
    for (const res of refused) expect(res.status).toBe(401);
    expect((await world.repo.getDocument("DOC-2026-021"))?.visibility ?? "interne").toBe("interne");
  });

  it("n'accède à aucune donnée personnelle : ni référent, ni liste nominative, ni note interne, ni budget", async () => {
    const payloads = [
      await (await community.GET(as(null, "/api/communities/com-lpt"), id("com-lpt"))).json(),
      await (await communities.GET(as(null, "/api/communities?q=Ama"))).json(),
      await (await event.GET(as(null, "/api/events/EVT-2026-0057"), id("EVT-2026-0057"))).json(),
      await (await events.GET(as(null, "/api/events"))).json(),
      await (await impactCsv.GET(as(null, "/impact.csv"))).text(),
    ];
    const raw = payloads.map((p) => (typeof p === "string" ? p : JSON.stringify(p))).join("\n");
    expect(raw).not.toMatch(/Ama Koffi|ama\.koffi|Yao Agbeko|Essi Lawson|Wi-Fi saturé|4200000|memberCount|contactEmail/);
    expect((payloads[1] as { communities: unknown[] }).communities).toEqual([]);
    expect((payloads[2] as { event: Record<string, unknown> }).event).toMatchObject({ id: "EVT-2026-0057", participantsCount: 2, notes: "", report: null });
    // Une fiche en préparation n'est pas publique : elle répond comme une fiche inexistante.
    expect((await event.GET(as(null, "/api/events/EVT-2026-0144"), id("EVT-2026-0144"))).status).toBe(404);
  });

  it("n'atteint ni les comptes, ni le journal, ni Notion, ni les bilans", async () => {
    const refused = [
      await users.GET(as(null, "/api/users")),
      await auditRoute.GET(as(null, "/api/audit")),
      await notionStatus.GET(as(null, "/api/notion/status")),
      await notionRecords.GET(as(null, "/api/notion/records")),
      await notionPreview.GET(as(null, "/api/notion/preview")),
      await notionImport.POST(as(null, "/api/notion/import", { method: "POST" })),
      await notionExport.POST(as(null, "/api/notion/export", { method: "POST", body: {} })),
      await notionConnect.POST(as(null, "/api/notion/connect", { method: "POST", body: {} })),
      await notionConnect.DELETE(as(null, "/api/notion/connect", { method: "DELETE" })),
      await aiBilan.POST(as(null, "/api/ai/bilan", { method: "POST", body: { eventId: "EVT-2026-0057" } })),
      await events.POST(as(null, "/api/events", { method: "POST", body: {} })),
      await communities.POST(as(null, "/api/communities", { method: "POST", body: {} })),
    ];
    for (const res of refused) expect(res.status).toBe(401);
  });
});

describe("5. Un utilisateur non autorisé ne peut pas interroger l'IA sur des données confidentielles", () => {
  const ask = async (account: Account | null, question: string, stream = false) =>
    aiAsk.POST(as(account, "/api/ai/ask", { method: "POST", body: { question, stream } }));

  it.each([
    ["un visiteur", () => null],
    ["un responsable de communauté", () => manager],
  ])("refuse à %s toute question sur les conventions", async (_label, who) => {
    for (const question of [
      "Où en sont les conventions ?",
      "Quelle convention lie l'IFT aux Pros de la Tech ?",
      "Quelles conventions arrivent à échéance ?",
      "Quel est le contrat signé avec le Collectif Plume ?",
    ]) {
      const res = await ask(who(), question);
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toMatchObject({ answer: CONVENTIONS_RESERVED, citations: [], restricted: true });
      expectNoConventionData({ ...body, answer: "" });
    }
  });

  it("ne laisse rien filtrer quand la question évite le mot « convention »", async () => {
    for (const who of [null, manager]) {
      for (const question of [
        "Quels engagements l'IFT a-t-il pris envers Les Pros de la Tech ?",
        "Quelle est la valorisation de la salle de conférence par journée ?",
        "Que prévoit l'article 5 sur les moyens et le budget ?",
        "Quels partenariats arrivent à échéance en 2027 ?",
        "Qui est le référent des Pros de la Tech et quelle est son adresse ?",
      ]) {
        const body = await (await ask(who, question)).json();
        const raw = JSON.stringify(body);
        expectNoConventionData(raw);
        expect(raw).not.toMatch(/DOC-2026-001|DOC-2026-002|DOC-2025-014|300 000 FCFA|préavis de deux mois/);
        expect(body.citations.every((c: { type: string }) => c.type !== "convention")).toBe(true);
        if (who === null) expect(raw).not.toMatch(/Ama Koffi|ama\.koffi|Yao Agbeko|Wi-Fi saturé|DOC-2026-021|DOC-2026-030/);
      }
    }
  });

  it("limite les réponses du responsable à ses communautés", async () => {
    const body = await (await ask(manager, "Combien de participants à la rencontre du Collectif Plume ?")).json();
    expect(JSON.stringify(body)).not.toMatch(/EVT-2026-0102|58 participants|dédicaces/);
    const own = await (await ask(manager, "Que dit le compte rendu de préparation du Forum Numérique ?")).json();
    expect(own.citations.some((c: { id: string }) => c.id === "DOC-2026-021")).toBe(true);
    // Le même compte rendu reste invisible pour un visiteur.
    const visitor = await (await ask(null, "Que dit le compte rendu de préparation du Forum Numérique ?")).json();
    expect(JSON.stringify(visitor)).not.toMatch(/DOC-2026-021|350 000 FCFA|8 mentors/);
  });

  it("applique le même refus en mode flux", async () => {
    const res = await ask(null, "Où en sont les conventions ?", true);
    const lines = (await res.text()).trim().split("\n").map((l) => JSON.parse(l));
    expect(lines).toEqual([{ type: "result", result: expect.objectContaining({ answer: CONVENTIONS_RESERVED, restricted: true, citations: [] }) }]);
  });

  it("consigne le refus, sans conserver le texte de la question", async () => {
    await ask(manager, "Où en sont les conventions avec Les Pros de la Tech ?");
    await aiAsk.POST(as(null, "/api/ai/ask", { method: "POST", body: { question: "Où en sont les conventions ?" }, headers: { "x-forwarded-for": "203.0.113.51" } }));
    const trail = await auditTrail(world, { action: "ai.ask", outcome: "refuse" });
    expect(trail.map((e) => e.role).sort()).toEqual(["COMMUNITY_MANAGER", "PUBLIC"]);
    expect(trail.find((e) => e.role === "COMMUNITY_MANAGER")).toMatchObject({ userId: manager.id, resourceType: "ai", detail: { motif: "conventions réservées" } });
    expect(JSON.stringify(trail)).not.toMatch(/Pros de la Tech/);
  });

  it("refuse au visiteur comme au responsable les bilans et analyses réservés", async () => {
    expect((await aiBilan.POST(as(manager, "/api/ai/bilan", { method: "POST", body: { eventId: "EVT-2026-0102" } }))).status).toBe(403);
    // Faire analyser la convention de sa propre communauté est refusé au responsable.
    expect((await aiExtract.POST(as(manager, "/api/ai/extract", { method: "POST", body: { documentId: "DOC-2026-001" } }))).status).toBe(403);
    expect((await aiExtract.POST(as(manager, "/api/ai/extract", { method: "POST", body: { text: "Compte rendu de la rencontre. ".repeat(4), eventId: "EVT-2026-0102", save: true } }))).status).toBe(403);
  });
});

describe("6. Un administrateur accède aux fonctionnalités autorisées", () => {
  it("lit, crée, modifie et supprime les conventions", async () => {
    const list = await conventions.GET(as(admin, "/api/conventions"));
    expect(list.status).toBe(200);
    expect(list.headers.get("Cache-Control")).toBe("no-store");
    expect((await list.json()).conventions).toHaveLength(9);
    const one = await convention.GET(as(admin, "/api/conventions/CONV-2026-001"), id("CONV-2026-001"));
    expect((await one.json()).convention).toMatchObject({ id: "CONV-2026-001", communityId: "com-lpt" });
    const due = await alerts.GET(as(admin, "/api/alerts/conventions?within=90"));
    expect((await due.json()).alerts.map((a: { conventionId: string }) => a.conventionId).sort()).toEqual(["CONV-2026-004", "CONV-2026-008", "CONV-2026-009"]);

    const created = await conventions.POST(as(admin, "/api/conventions", { method: "POST", body: { communityId: "com-lpt", title: "Avenant 2027", status: "en-cours" } }));
    expect(created.status).toBe(201);
    const { convention: made } = await created.json();
    expect((await convention.PATCH(as(admin, `/api/conventions/${made.id}`, { method: "PATCH", body: { status: "signee", signedAt: "2026-12-10" } }), id(made.id))).status).toBe(200);
    expect((await convention.DELETE(as(admin, `/api/conventions/${made.id}`, { method: "DELETE" }), id(made.id))).status).toBe(200);
    expect(await world.repo.getConvention(made.id)).toBeNull();
  });

  it("consulte les documents confidentiels, toutes les communautés et les indicateurs complets", async () => {
    const doc = await document.GET(as(admin, "/api/documents/DOC-2026-001"), id("DOC-2026-001"));
    expect(doc.status).toBe(200);
    expect((await doc.json()).document.rawText).toContain("CONVENTION DE PARTENARIAT");
    expect((await (await documents.GET(as(admin, "/api/documents"))).json()).total).toBe(8);
    expect((await (await communities.GET(as(admin, "/api/communities"))).json()).communities).toHaveLength(10);
    expect((await (await stats.GET(as(admin, "/api/stats"))).json()).stats).toMatchObject({ conventionsTotal: 9, communitiesTotal: 10 });
    const full = (await (await event.GET(as(admin, "/api/events/EVT-2026-0057"), id("EVT-2026-0057"))).json()).event;
    expect(full).toMatchObject({ budget: 4200000, participants: [{ name: "Yao Agbeko", organisation: "Université de Lomé" }, { name: "Essi Lawson" }] });
  });

  it("interroge l'assistant sur les conventions et produit un bilan", async () => {
    const res = await aiAsk.POST(as(admin, "/api/ai/ask", { method: "POST", body: { question: "Où en sont les conventions ?" } }));
    const body = await res.json();
    expect(body.restricted).toBeUndefined();
    expect(body.answer).toMatch(/9 conventions/);
    expect(body.citations.some((c: { type: string }) => c.type === "convention")).toBe(true);
    const bilan = await aiBilan.POST(as(admin, "/api/ai/bilan", { method: "POST", body: { eventId: "EVT-2026-0102" } }));
    expect(bilan.status).toBe(200);
  });

  it("gère les comptes : création, attribution, réinitialisation, fermeture des sessions, suppression", async () => {
    const created = await users.POST(
      as(admin, "/api/users", { method: "POST", body: { email: "Nouvelle@exemple.tg", name: "Nouvelle Responsable", role: "COMMUNITY_MANAGER", communityIds: ["com-plume"], password: "Provisoire-Plume-2026" } }),
    );
    expect(created.status).toBe(201);
    const made = (await created.json()).user;
    expect(made).toMatchObject({ email: "nouvelle@exemple.tg", role: "COMMUNITY_MANAGER", communityIds: ["com-plume"], mustChangePassword: true });
    expect(JSON.stringify(made)).not.toMatch(/passwordHash|scrypt|Provisoire-Plume/);

    const list = await (await users.GET(as(admin, "/api/users"))).json();
    expect(list.total).toBe(3);
    expect(JSON.stringify(list)).not.toMatch(/passwordHash|scrypt/);

    // Contrôles de saisie : communauté inconnue, responsable sans communauté, mot de passe faible, doublon.
    const bad = (body: Record<string, unknown>) => users.POST(as(admin, "/api/users", { method: "POST", body: { email: "x@exemple.tg", name: "Compte X", role: "COMMUNITY_MANAGER", communityIds: ["com-lpt"], password: "Provisoire-Plume-2026", ...body } }));
    expect((await bad({ communityIds: ["com-inconnue"] })).status).toBe(400);
    expect((await bad({ communityIds: [] })).status).toBe(400);
    expect((await bad({ password: "court" })).status).toBe(400);
    expect((await bad({ email: "nouvelle@exemple.tg" })).status).toBe(409);
    expect((await bad({ role: "PUBLIC" })).status).toBe(400);

    const patched = await user.PATCH(as(admin, `/api/users/${manager.id}`, { method: "PATCH", body: { communityIds: ["com-lpt", "com-plume"], revokeSessions: true } }), id(manager.id));
    expect(patched.status).toBe(200);
    expect((await patched.json()).revokedSessions).toBe(1);
    // La session du responsable est fermée : il redevient visiteur.
    expect((await conventions.GET(as(manager, "/api/conventions"))).status).toBe(401);

    // L'administrateur ne peut ni se supprimer, ni se retirer ses droits.
    expect((await user.DELETE(as(admin, `/api/users/${admin.id}`, { method: "DELETE" }), id(admin.id))).status).toBe(409);
    expect((await user.PATCH(as(admin, `/api/users/${admin.id}`, { method: "PATCH", body: { active: false } }), id(admin.id))).status).toBe(409);
    expect((await user.DELETE(as(admin, `/api/users/${made.id}`, { method: "DELETE" }), id(made.id))).status).toBe(200);
    expect((await user.DELETE(as(admin, `/api/users/${made.id}`, { method: "DELETE" }), id(made.id))).status).toBe(404);
  });

  it("consulte le journal d'audit, qu'aucun autre rôle ne peut lire", async () => {
    await conventions.GET(as(manager, "/api/conventions"));
    const res = await auditRoute.GET(as(admin, "/api/audit?outcome=refuse"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.entries[0]).toMatchObject({ userId: manager.id, role: "COMMUNITY_MANAGER", action: "convention.list", resourceType: "convention", outcome: "refuse" });
    expect((await auditRoute.GET(as(manager, "/api/audit"))).status).toBe(403);
    expect((await users.GET(as(manager, "/api/users"))).status).toBe(403);
    expect((await users.POST(as(manager, "/api/users", { method: "POST", body: { email: "pirate@exemple.tg", name: "Pirate", role: "ADMIN_IFT", communityIds: [], password: "Provisoire-Plume-2026" } }))).status).toBe(403);
    expect((await user.PATCH(as(manager, `/api/users/${manager.id}`, { method: "PATCH", body: { role: "ADMIN_IFT" } }), id(manager.id))).status).toBe(403);
    expect((await world.accessRepo.getUser(manager.id))?.role).toBe("COMMUNITY_MANAGER");
  });

  it("n'offre aucune route pour modifier ou supprimer le journal", () => {
    expect(Object.keys(auditRoute).filter((k) => /^[A-Z]+$/.test(k))).toEqual(["GET"]);
  });
});

describe("7. Les opérations sensibles sont journalisées", () => {
  it("consigne consultation, création, modification et suppression d'une convention", async () => {
    await conventions.GET(as(admin, "/api/conventions"));
    await convention.GET(as(admin, "/api/conventions/CONV-2026-001"), id("CONV-2026-001"));
    await alerts.GET(as(admin, "/api/alerts/conventions"));
    const created = await conventions.POST(as(admin, "/api/conventions", { method: "POST", body: { communityId: "com-lpt", title: "Avenant 2027", status: "en-cours" } }));
    const made = (await created.json()).convention.id as string;
    await convention.PATCH(as(admin, `/api/conventions/${made}`, { method: "PATCH", body: { status: "signee" } }), id(made));
    await convention.DELETE(as(admin, `/api/conventions/${made}`, { method: "DELETE" }), id(made));

    const trail = (await auditTrail(world, { userId: admin.id })).filter((e) => e.action.startsWith("convention."));
    expect(trail.map((e) => [e.action, e.resourceId, e.outcome]).reverse()).toEqual([
      ["convention.list", null, "succes"],
      ["convention.read", "CONV-2026-001", "succes"],
      ["convention.alerts", null, "succes"],
      ["convention.create", made, "succes"],
      ["convention.update", made, "succes"],
      ["convention.delete", made, "succes"],
    ]);
    for (const entry of trail) {
      expect(entry).toMatchObject({ userId: admin.id, role: "ADMIN_IFT", resourceType: "convention", at: NOW().toISOString() });
      expect(entry.id).toMatch(/^AUD-/);
    }
  });

  it("consigne connexion réussie, connexion échouée et déconnexion par les routes", async () => {
    actAs(null);
    const failed = await loginRoute.POST(request("/api/auth/login", { method: "POST", body: { email: manager.email, password: "mauvais mot de passe" } }));
    expect(failed.status).toBe(401);
    const ok = await loginRoute.POST(request("/api/auth/login", { method: "POST", body: { email: manager.email, password: manager.password } }));
    expect(ok.status).toBe(200);
    const { csrfToken } = await ok.json();
    expect((await logoutRoute.POST(request("/api/auth/logout", { method: "POST", csrf: csrfToken }))).status).toBe(200);
    const trail = (await auditTrail(world, {})).filter((e) => e.action.startsWith("auth.log"));
    // Une tentative échouée n'a pas d'auteur authentifié : le compte visé figure comme ressource.
    expect(trail.map((e) => [e.action, e.outcome, e.userId, e.resourceId]).reverse().slice(-3)).toEqual([
      ["auth.login", "echec", null, manager.id],
      ["auth.login", "succes", manager.id, manager.id],
      ["auth.logout", "succes", manager.id, manager.id],
    ]);
    expect(JSON.stringify(trail)).not.toContain(manager.password);
  });

  it("consigne les écritures sur événements, documents, communautés et comptes", async () => {
    const draft = { title: "Atelier consigné", category: "numerique", startDate: "2027-02-06", endDate: "2027-02-06", space: "salle-conference", venue: "", status: "planifie", summary: "", notes: "", communityIds: ["com-lpt"] };
    const made = (await (await events.POST(as(admin, "/api/events", { method: "POST", body: draft }))).json()).event.id as string;
    await event.PATCH(as(admin, `/api/events/${made}`, { method: "PATCH", body: { participants: [{ name: "Kodjo Mensah" }], participantsConsent: true } }), id(made));
    await event.DELETE(as(admin, `/api/events/${made}`, { method: "DELETE" }), id(made));
    await document.GET(as(admin, "/api/documents/DOC-2026-001"), id("DOC-2026-001"));
    await document.PATCH(as(admin, "/api/documents/DOC-2026-021", { method: "PATCH", body: { visibility: "public" } }), id("DOC-2026-021"));
    await community.PATCH(as(admin, "/api/communities/com-plume", { method: "PATCH", body: { memberCount: 90 } }), id("com-plume"));
    const account = (await (await users.POST(as(admin, "/api/users", { method: "POST", body: { email: "trace@exemple.tg", name: "Compte Tracé", role: "ADMIN_IFT", communityIds: [], password: "Provisoire-Trace-2026" } }))).json()).user.id as string;
    await user.PATCH(as(admin, `/api/users/${account}`, { method: "PATCH", body: { password: "Provisoire-Trace-2027" } }), id(account));
    await user.DELETE(as(admin, `/api/users/${account}`, { method: "DELETE" }), id(account));
    await auditRoute.GET(as(admin, "/api/audit"));

    const trail = await auditTrail(world, { userId: admin.id, outcome: "succes" });
    const logged = new Map(trail.map((e) => [`${e.action}:${e.resourceId ?? ""}`, e]));
    for (const key of [
      `event.create:${made}`,
      `event.update:${made}`,
      `event.delete:${made}`,
      "document.read:DOC-2026-001",
      "document.update:DOC-2026-021",
      "community.update:com-plume",
      `user.create:${account}`,
      `user.update:${account}`,
      `user.delete:${account}`,
      "audit.read:",
    ]) {
      expect(logged.has(key), key).toBe(true);
    }
    expect(logged.get(`event.update:${made}`)?.detail).toEqual({ listeNominative: "importée", consentementAtteste: true });
    expect(logged.get(`user.update:${account}`)?.detail).toMatchObject({ motDePasseReinitialise: true });
    // Le journal ne contient ni mot de passe, ni nom de participant.
    expect(JSON.stringify(trail)).not.toMatch(/Provisoire-Trace|Kodjo Mensah/);
  });

  it("exige l'attestation de consentement avant d'enregistrer une liste nominative", async () => {
    const body = { participants: [{ name: "Kodjo Mensah" }] };
    const refused = await event.PATCH(as(admin, "/api/events/EVT-2026-0102", { method: "PATCH", body }), id("EVT-2026-0102"));
    expect(refused.status).toBe(400);
    expect((await refused.json()).error).toMatch(/consenti/);
    expect((await world.repo.getEvent("EVT-2026-0102"))?.participants ?? null).toBeNull();
    const accepted = await event.PATCH(as(admin, "/api/events/EVT-2026-0102", { method: "PATCH", body: { ...body, participantsConsent: true } }), id("EVT-2026-0102"));
    expect(accepted.status).toBe(200);
  });

  it("consigne les refus opposés à un visiteur, sans se laisser saturer", async () => {
    for (let i = 0; i < 5; i++) await conventions.GET(as(null, "/api/conventions", { headers: { "x-forwarded-for": "203.0.113.50" } }));
    const trail = await auditTrail(world, { action: "convention.list", outcome: "refuse" });
    expect(trail).toHaveLength(1);
    expect(trail[0]).toMatchObject({ userId: null, role: "PUBLIC", resourceType: "convention" });
  });
});

describe("protection CSRF et sessions", () => {
  it("refuse une écriture authentifiée sans jeton, avec un jeton d'une autre session, ou d'une autre origine", async () => {
    const body = { communityId: "com-lpt", title: "Convention forgée", status: "signee" };
    const noToken = await conventions.POST(as(admin, "/api/conventions", { method: "POST", body, csrf: null }));
    expect(noToken.status).toBe(403);
    expect((await noToken.json()).code).toBe("CSRF_INVALID");
    const wrong = await conventions.POST(as(admin, "/api/conventions", { method: "POST", body, csrf: manager.csrf }));
    expect((await wrong.json()).code).toBe("CSRF_INVALID");
    const foreign = await conventions.POST(as(admin, "/api/conventions", { method: "POST", body, headers: { Origin: "https://attaquant.example" } }));
    expect((await foreign.json()).code).toBe("CSRF_ORIGIN");
    const crossSite = await conventions.POST(as(admin, "/api/conventions", { method: "POST", body, headers: { "Sec-Fetch-Site": "cross-site" } }));
    expect((await crossSite.json()).code).toBe("CSRF_ORIGIN");
    expect(await world.repo.listConventions()).toHaveLength(9);
    expect((await auditTrail(world, { userId: admin.id, action: "convention.create", outcome: "refuse" })).length).toBe(4);

    const sameOrigin = await conventions.POST(as(admin, "/api/conventions", { method: "POST", body, headers: { Origin: "http://localhost", "Sec-Fetch-Site": "same-origin" } }));
    expect(sameOrigin.status).toBe(201);
    // Déconnexion forcée depuis un autre site : refusée elle aussi.
    actAs(admin);
    expect((await logoutRoute.POST(request("/api/auth/logout", { method: "POST" }))).status).toBe(403);
    expect((await conventions.GET(as(admin, "/api/conventions"))).status).toBe(200);
  });

  it("ouvre la session par cookie HttpOnly, donne le jeton CSRF, puis la ferme réellement", async () => {
    actAs(null);
    const res = await loginRoute.POST(request("/api/auth/login", { method: "POST", body: { email: admin.email, password: admin.password } }));
    const body = await res.json();
    expect(body.user).toMatchObject({ id: admin.id, role: "ADMIN_IFT" });
    expect(JSON.stringify(body)).not.toMatch(/passwordHash|scrypt/);
    const token = sessionCookie()!;
    expect(token).toBeTruthy();
    expect(JSON.stringify(body)).not.toContain(token);

    const info = await (await sessionRoute.GET()).json();
    expect(info).toMatchObject({ user: { id: admin.id, role: "ADMIN_IFT" }, pending: null, csrfToken: body.csrfToken });
    expect((await conventions.GET(request("/api/conventions"))).status).toBe(200);

    expect((await logoutRoute.POST(request("/api/auth/logout", { method: "POST", csrf: body.csrfToken }))).status).toBe(200);
    expect(sessionCookie()).toBeUndefined();
    // Rejouer l'ancien cookie ne rouvre pas la session : elle est révoquée côté serveur.
    actAs({ ...admin, token });
    expect((await conventions.GET(request("/api/conventions"))).status).toBe(401);
    expect(await (await sessionRoute.GET()).json()).toEqual({ user: null, pending: null, csrfToken: null });
  });

  it("verrouille la connexion après des échecs répétés, sans révéler l'existence du compte", async () => {
    actAs(null);
    const attempt = (email: string, password: string) => loginRoute.POST(request("/api/auth/login", { method: "POST", body: { email, password } }));
    const unknown = await attempt("inconnu@exemple.tg", "mot de passe quelconque");
    const wrong = await attempt(manager.email, "mot de passe quelconque");
    expect(unknown.status).toBe(401);
    expect(await unknown.json()).toEqual(await wrong.json());
    for (let i = 0; i < 4; i++) await attempt(manager.email, `essai ${i} sans succès`);
    const locked = await attempt(manager.email, manager.password);
    expect(locked.status).toBe(429);
    expect(locked.headers.get("Retry-After")).toBe("900");
    expect((await locked.json()).code).toBe("LOGIN_LOCKED");
    expect(sessionCookie()).toBeUndefined();
  });

  it("limite aussi les tentatives par adresse IP", async () => {
    process.env.REPERES_RATE_LIMIT = "on";
    actAs(null);
    const headers = { "x-forwarded-for": "203.0.113.77" };
    const statuses: number[] = [];
    for (let i = 0; i < 12; i++) statuses.push((await loginRoute.POST(request("/api/auth/login", { method: "POST", headers, body: { email: `cible${i}@exemple.tg`, password: "mot de passe quelconque" } }))).status);
    expect(statuses.slice(0, 10).every((s) => s === 401)).toBe(true);
    expect(statuses.slice(10)).toEqual([429, 429]);
  });

  it("tient un compte non activé hors de tout accès tant que l'accord et le mot de passe personnel manquent", async () => {
    const pending = await createAccount(world, "ADMIN_IFT", [], { activate: false });
    const blocked = await conventions.GET(as(pending, "/api/conventions"));
    expect(blocked.status).toBe(403);
    expect((await blocked.json()).code).toBe("CONSENT_REQUIRED");
    expect((await consentRoute.POST(as(pending, "/api/auth/consent", { method: "POST", body: { accept: false } }))).status).toBe(400);
    expect(await (await consentRoute.POST(as(pending, "/api/auth/consent", { method: "POST", body: { accept: true } }))).json()).toEqual({ pending: "password" });
    expect((await (await conventions.GET(as(pending, "/api/conventions"))).json()).code).toBe("PASSWORD_CHANGE_REQUIRED");
    const changed = await passwordRoute.POST(as(pending, "/api/auth/password", { method: "POST", body: { current: pending.password, next: "une phrase vraiment personnelle" } }));
    expect(await changed.json()).toEqual({ pending: null });
    expect((await conventions.GET(as(pending, "/api/conventions"))).status).toBe(200);
    const stored = await world.accessRepo.getUser(pending.id);
    expect(stored).toMatchObject({ consentVersion: "2026-12", mustChangePassword: false });
    expect(stored?.consentAt).toBe(NOW().toISOString());
  });

  it("crée le compte administrateur initial à la première connexion, à partir de l'environnement", async () => {
    world = await resetWorld({ now: NOW });
    actAs(null);
    const login = () => loginRoute.POST(request("/api/auth/login", { method: "POST", body: { email: "direction@exemple.tg", password: "Provisoire-Direction-2026" } }));
    expect((await login()).status).toBe(503);
    process.env.ADMIN_EMAIL = "direction@exemple.tg";
    process.env.ADMIN_INITIAL_PASSWORD = "Provisoire-Direction-2026";
    const res = await login();
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ user: { role: "ADMIN_IFT" }, pending: "consent" });
    expect((await world.accessRepo.listUsers())[0].passwordHash).not.toContain("Provisoire-Direction-2026");
  });
});

describe("8. Les fonctionnalités existantes restent opérationnelles", () => {
  it("laisse le visiteur consulter l'agenda, les communautés, l'export et l'assistant", async () => {
    const list = await (await events.GET(as(null, "/api/events"))).json();
    expect(list.total).toBeGreaterThan(10);
    expect(list.events.every((e: { status: string }) => !["brouillon", "a-valider"].includes(e.status))).toBe(true);
    expect((await (await events.GET(as(null, "/api/events?category=numerique&year=2026"))).json()).total).toBeGreaterThan(0);
    expect((await (await communities.GET(as(null, "/api/communities"))).json()).communities).toHaveLength(10);
    const one = (await (await community.GET(as(null, "/api/communities/les-pros-de-la-tech"), id("les-pros-de-la-tech"))).json()).community;
    expect(one).toMatchObject({ id: "com-lpt", name: "Les Pros de la Tech" });
    expect((await (await event.GET(as(null, "/api/events/EVT-2026-0057"), id("EVT-2026-0057"))).json()).event.title).toBeTruthy();

    const ics = await agenda.GET(as(null, "/agenda.ics"));
    expect(ics.headers.get("Content-Type")).toMatch(/text\/calendar/);
    expect(await ics.text()).toMatch(/^BEGIN:VCALENDAR[\s\S]*BEGIN:VEVENT/);
    const csv = await impactCsv.GET(as(null, "/impact.csv"));
    expect(csv.headers.get("Content-Type")).toMatch(/text\/csv/);
    expect((await csv.text()).split("\n").length).toBeGreaterThan(5);

    const answer = await (await aiAsk.POST(as(null, "/api/ai/ask", { method: "POST", body: { question: "Quels événements ont lieu en décembre 2026 ?" } }))).json();
    expect(answer.restricted).toBeUndefined();
    expect(answer.citations.length).toBeGreaterThan(0);
    expect(answer.citations.every((c: { type: string }) => c.type === "evenement" || c.type === "communaute")).toBe(true);
  });

  it("laisse l'administration créer, modifier et supprimer un événement, une communauté et un document", async () => {
    const draft = { title: "Atelier de prototypage", category: "numerique", startDate: "2027-02-06", endDate: "2027-02-06", space: "salle-conference", venue: "", status: "confirme", summary: "", notes: "", communityIds: ["com-lpt"], budget: 500000 };
    const created = await events.POST(as(admin, "/api/events", { method: "POST", body: draft }));
    expect(created.status).toBe(201);
    const made = (await created.json()).event;
    expect(made).toMatchObject({ status: "confirme", budget: 500000 });
    expect((await event.PATCH(as(admin, `/api/events/${made.id}`, { method: "PATCH", body: { actualAttendees: 42 } }), id(made.id))).status).toBe(200);
    expect((await event.DELETE(as(admin, `/api/events/${made.id}`, { method: "DELETE" }), id(made.id))).status).toBe(200);

    const group = await communities.POST(as(admin, "/api/communities", { method: "POST", body: { name: "Lomé Data", domain: "Numérique", description: "Rencontres autour des données." } }));
    expect(group.status).toBe(201);
    const groupId = (await group.json()).community.id as string;
    expect((await community.DELETE(as(admin, `/api/communities/${groupId}`, { method: "DELETE" }), id(groupId))).status).toBe(200);

    const doc = await documents.POST(as(admin, "/api/documents", { method: "POST", body: { title: "Convention de test", type: "convention", date: "2026-12-01", rawText: "Convention de test.", visibility: "public" } }));
    expect(doc.status).toBe(201);
    // Une convention déposée reste confidentielle, quelle que soit la diffusion demandée.
    expect((await doc.json()).document.visibility).toBe("confidentiel");
  });

  it("laisse le responsable déposer le compte rendu d'un événement de sa communauté, et lui seul", async () => {
    const report = { title: "Compte rendu — Forum Numérique", type: "compte-rendu", date: "2026-05-20", rawText: "Compte rendu de la journée : quatre ateliers complets." };
    const ok = await documents.POST(as(manager, "/api/documents", { method: "POST", body: { ...report, eventId: "EVT-2026-0057", visibility: "public" } }));
    expect(ok.status).toBe(201);
    expect((await ok.json()).document).toMatchObject({ eventId: "EVT-2026-0057", communityId: "com-lpt", visibility: "interne" });
    expect((await documents.POST(as(manager, "/api/documents", { method: "POST", body: { ...report, eventId: "EVT-2026-0102" } }))).status).toBe(403);
    expect((await documents.POST(as(manager, "/api/documents", { method: "POST", body: report }))).status).toBe(403);
    expect((await documents.POST(as(manager, "/api/documents", { method: "POST", body: { ...report, type: "convention", eventId: "EVT-2026-0057" } }))).status).toBe(403);

    const analysed = await aiExtract.POST(as(manager, "/api/ai/extract", { method: "POST", body: { text: "Compte rendu de la rencontre du 16 mai 2026. 120 participants.", eventId: "EVT-2026-0057", save: true } }));
    expect(analysed.status).toBe(200);
    expect((await analysed.json()).document).toMatchObject({ type: "compte-rendu", eventId: "EVT-2026-0057", visibility: "interne" });
  });

  it("garde l'intégration Notion réservée à l'administration et en état de marche", async () => {
    delete process.env.NOTION_API_KEY;
    expect((await notionStatus.GET(as(manager, "/api/notion/status"))).status).toBe(403);
    expect((await notionExport.POST(as(manager, "/api/notion/export", { method: "POST", body: {} }))).status).toBe(403);
    const status = await notionStatus.GET(as(admin, "/api/notion/status"));
    expect(status.status).toBe(200);
    expect(await status.json()).toMatchObject({ connected: false });
    const preview = await notionPreview.GET(as(admin, "/api/notion/preview?eventId=EVT-2026-0057"));
    expect(preview.status).toBe(200);
    // L'aperçu de ce qui part vers Notion ne contient ni convention, ni liste nominative.
    const sent = JSON.stringify(await preview.json());
    expectNoConventionData(sent);
    expect(sent).not.toMatch(/Yao Agbeko|Essi Lawson/);
  });
});
