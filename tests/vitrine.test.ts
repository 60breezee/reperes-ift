import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", async () => (await import("./helpers/session")).nextHeadersMock);

import * as communities from "@/app/api/communities/route";
import * as community from "@/app/api/communities/[id]/route";
import * as events from "@/app/api/events/route";
import * as event from "@/app/api/events/[id]/route";
import { can, projectCommunity, projectEvent, publishedSpeakers, speakersDetail } from "@/lib/access/policy";
import { PUBLIC_ACTOR } from "@/lib/access/roles";
import { buildCorpus } from "@/lib/ai/retrieval";
import { eventToNotionBlocks } from "@/lib/notion/blocks";
import { eventToNotionProperties, type NotionSchema } from "@/lib/notion/mapping";
import { filterCommunities } from "@/lib/repository/filters";
import { communityPatchSchema, eventPatchSchema } from "@/lib/schemas";
import type { Community, Event } from "@/lib/types";
import { shareText } from "@/components/calendar-links";
import { actAs, auditTrail, createAccount, params, request, resetWorld, type Account, type World } from "./helpers/session";

/**
 * Vitrine publique : ce que la page d'accueil, l'annuaire et les fiches montrent sans compte.
 * Les règles sont vérifiées sur les projections et sur les routes elles-mêmes.
 */
const NOW = () => new Date("2026-12-16T09:00:00.000Z");
let world: World;
let admin: Account;
let manager: Account;

type Init = Parameters<typeof request>[1];
function as(account: Account | null, path: string, init?: Init) {
  actAs(account);
  return request(path, init, account);
}
const id = (value: string) => params({ id: value });

const PUBLIC_FIELDS = {
  themes: ["Intelligence artificielle", "No-code"],
  publicEmail: "bonjour@communaute-exemple.tg",
  links: [{ kind: "linkedin" as const, url: "https://www.linkedin.com/company/communaute-exemple" }],
  highlights: ["Tech Meetup organisé à l'IFT"],
  website: "https://communaute-exemple.tg",
};
const SPEAKERS = [
  { name: "Afi Publiée", role: "Conférence d'ouverture", consent: true },
  { name: "Kodjo Réservé", role: "Atelier", consent: false },
];

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW() });
  process.env.REPERES_RATE_LIMIT = "off";
  delete process.env.ADMIN_EMAIL;
  delete process.env.ADMIN_INITIAL_PASSWORD;
  world = await resetWorld({ now: NOW });
  admin = await createAccount(world, "ADMIN_IFT");
  manager = await createAccount(world, "COMMUNITY_MANAGER", ["com-lpt"]);
  await world.repo.updateCommunity("com-lpt", { contactName: "Ama Koffi", contactEmail: "ama.koffi@exemple.tg", memberCount: 120, partnershipStatus: "actif" });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("présentation publique d'une communauté", () => {
  it("montre au visiteur les informations publiques, jamais le référent ni le suivi interne", async () => {
    const saved = await community.PATCH(as(admin, "/api/communities/com-lpt", { method: "PATCH", body: { ...PUBLIC_FIELDS, iftPartner: true } }), id("com-lpt"));
    expect(saved.status).toBe(200);

    const card = (await (await community.GET(as(null, "/api/communities/com-lpt"), id("com-lpt"))).json()).community as Community;
    expect(card).toMatchObject({ ...PUBLIC_FIELDS, iftPartner: true });
    expect(Object.keys(card).sort()).toEqual(["description", "domain", "eventsCount", "highlights", "id", "iftPartner", "links", "name", "notionPageId", "publicEmail", "slug", "themes", "website"]);
    expect(JSON.stringify(card)).not.toMatch(/Ama Koffi|ama\.koffi|memberCount|partnershipStatus|contactEmail/);
  });

  it("ne mentionne le partenariat avec l'IFT que s'il est officiellement validé", async () => {
    const [base] = await world.repo.listCommunities({ q: "Pros de la Tech" });
    // Un partenariat suivi en interne n'est pas une validation publique.
    expect(projectCommunity({ ...base, partnershipStatus: "actif" }, "public").iftPartner).toBe(false);
    expect(projectCommunity({ ...base, iftPartner: null }, "public").iftPartner).toBe(false);
    expect(projectCommunity({ ...base, iftPartner: false }, "public").iftPartner).toBe(false);
    expect(projectCommunity({ ...base, iftPartner: true }, "public").iftPartner).toBe(true);
  });

  it("réserve la saisie de ces informations à l'administration", async () => {
    const body = { themes: ["Détourné"], iftPartner: true };
    expect((await community.PATCH(as(null, "/api/communities/com-lpt", { method: "PATCH", body }), id("com-lpt"))).status).toBe(401);
    expect((await community.PATCH(as(manager, "/api/communities/com-lpt", { method: "PATCH", body }), id("com-lpt"))).status).toBe(403);
    const stored = await world.repo.getCommunity("com-lpt");
    expect(stored?.themes ?? null).toBeNull();
    expect(stored?.iftPartner ?? null).toBeNull();
  });

  it("n'accepte que des adresses web http(s) et des réseaux connus", () => {
    const ok = (data: unknown) => communityPatchSchema.safeParse(data).success;
    expect(ok(PUBLIC_FIELDS)).toBe(true);
    expect(ok({ website: "javascript:alert(1)" })).toBe(false);
    expect(ok({ website: "data:text/html,<script>" })).toBe(false);
    expect(ok({ links: [{ kind: "linkedin", url: "javascript:alert(1)" }] })).toBe(false);
    expect(ok({ links: [{ kind: "linkedin", url: "https://exemple.tg/\"><script>" }] })).toBe(false);
    expect(ok({ links: [{ kind: "inconnu", url: "https://exemple.tg" }] })).toBe(false);
    expect(ok({ publicEmail: "pas-une-adresse" })).toBe(false);
    expect(ok({ themes: Array.from({ length: 13 }, (_, i) => `Thème ${i}`) })).toBe(false);
    expect(ok({ website: null, links: null, themes: null, highlights: null, publicEmail: null })).toBe(true);
  });
});

describe("annuaire : recherche et filtres", () => {
  it("filtre par thématique et par domaine, sans tenir compte des accents ni de la casse", async () => {
    await world.repo.updateCommunity("com-lpt", { themes: ["Intelligence artificielle", "Développement web"] });
    await world.repo.updateCommunity("com-figma-lome", { themes: ["Design d'interface"] });
    const all = await world.repo.listCommunities();

    expect(filterCommunities(all, { theme: "intelligence ARTIFICIELLE" }).map((c) => c.id)).toEqual(["com-lpt"]);
    expect(filterCommunities(all, { theme: "Design" })).toEqual([]);
    expect(filterCommunities(all, { q: "developpement web" }).map((c) => c.id)).toEqual(["com-lpt"]);
    const lpt = all.find((c) => c.id === "com-lpt")!;
    expect(filterCommunities(all, { domain: lpt.domain, theme: "Développement web" }).map((c) => c.id)).toEqual(["com-lpt"]);
    expect(filterCommunities(all, { domain: "Domaine inexistant", theme: "Développement web" })).toEqual([]);
  });

  it("applique le filtre sur la route publique, et ne cherche pas dans les champs réservés", async () => {
    await world.repo.updateCommunity("com-lpt", { themes: ["Intelligence artificielle"] });
    const byTheme = (await (await communities.GET(as(null, "/api/communities?theme=Intelligence%20artificielle"))).json()).communities as Community[];
    expect(byTheme.map((c) => c.id)).toEqual(["com-lpt"]);
    // Le nom du référent n'est pas un critère de recherche pour un visiteur.
    expect((await (await communities.GET(as(null, "/api/communities?q=Ama%20Koffi"))).json()).communities).toEqual([]);
  });
});

describe("intervenants d'un événement", () => {
  it("ne publie que les intervenants qui ont donné leur accord", async () => {
    const saved = await event.PATCH(
      as(admin, "/api/events/EVT-2026-0057", { method: "PATCH", body: { speakers: SPEAKERS, practicalInfo: "Entrée libre.", infoUrl: "https://exemple.tg/inscription" } }),
      id("EVT-2026-0057"),
    );
    expect(saved.status).toBe(200);
    expect((await saved.json()).event.speakers).toHaveLength(2);

    const one = (await (await event.GET(as(null, "/api/events/EVT-2026-0057"), id("EVT-2026-0057"))).json()).event as Event;
    expect(one.speakers).toEqual([{ name: "Afi Publiée", role: "Conférence d'ouverture", consent: true }]);
    expect(one).toMatchObject({ practicalInfo: "Entrée libre.", infoUrl: "https://exemple.tg/inscription" });
    const list = await (await events.GET(as(null, "/api/events"))).json();
    expect(JSON.stringify([one, list])).not.toContain("Kodjo Réservé");

    // Le responsable de la communauté organisatrice voit la fiche de travail complète.
    const own = (await (await event.GET(as(manager, "/api/events/EVT-2026-0057"), id("EVT-2026-0057"))).json()).event as Event;
    expect(own.speakers?.map((s) => s.name)).toEqual(["Afi Publiée", "Kodjo Réservé"]);
  });

  it("retire un intervenant de la page publique dès que son accord est retiré", async () => {
    await world.repo.updateEvent("EVT-2026-0057", { speakers: SPEAKERS });
    await event.PATCH(as(admin, "/api/events/EVT-2026-0057", { method: "PATCH", body: { speakers: SPEAKERS.map((s) => ({ ...s, consent: false })) } }), id("EVT-2026-0057"));
    const one = (await (await event.GET(as(null, "/api/events/EVT-2026-0057"), id("EVT-2026-0057"))).json()).event as Event;
    expect(one.speakers).toEqual([]);
  });

  it("exige une réponse explicite sur l'accord : ni valeur par défaut, ni valeur approchante", () => {
    const ok = (speakers: unknown) => eventPatchSchema.safeParse({ speakers }).success;
    expect(ok([{ name: "Afi Publiée", consent: true }])).toBe(true);
    expect(ok([{ name: "Afi Publiée" }])).toBe(false);
    expect(ok([{ name: "Afi Publiée", consent: "oui" }])).toBe(false);
    expect(ok([{ name: "A", consent: true }])).toBe(false);
    expect(publishedSpeakers({ speakers: [{ name: "Sans réponse", consent: "true" as unknown as boolean }] })).toEqual([]);
    expect(publishedSpeakers({ speakers: null })).toEqual([]);
    expect(eventPatchSchema.safeParse({ infoUrl: "javascript:alert(1)" }).success).toBe(false);
  });

  it("laisse le responsable renseigner les intervenants de son événement, et consigne des effectifs sans nom", async () => {
    const res = await event.PATCH(as(manager, "/api/events/EVT-2026-0057", { method: "PATCH", body: { speakers: SPEAKERS } }), id("EVT-2026-0057"));
    expect(res.status).toBe(200);
    expect((await event.PATCH(as(manager, "/api/events/EVT-2026-0102", { method: "PATCH", body: { speakers: SPEAKERS } }), id("EVT-2026-0102"))).status).toBe(403);
    expect((await event.PATCH(as(null, "/api/events/EVT-2026-0057", { method: "PATCH", body: { speakers: [] } }), id("EVT-2026-0057"))).status).toBe(401);

    const trail = await auditTrail(world, { userId: manager.id, action: "event.update", outcome: "succes" });
    expect(trail.at(-1)?.detail).toEqual({ intervenants: 2, accordPublication: 1 });
    expect(JSON.stringify(await auditTrail(world))).not.toMatch(/Afi Publiée|Kodjo Réservé/);
    expect(speakersDetail(null)).toEqual({ intervenants: 0, accordPublication: 0 });
  });

  it("ne transmet les intervenants et les contacts ni à l'assistant, ni à Notion", async () => {
    await world.repo.updateEvent("EVT-2026-0057", { speakers: SPEAKERS });
    await world.repo.updateCommunity("com-lpt", PUBLIC_FIELDS);
    const [allEvents, allCommunities, documents] = await Promise.all([world.repo.listEvents(), world.repo.listCommunities(), world.repo.listDocuments()]);
    const stored = allEvents.find((e) => e.id === "EVT-2026-0057")!;

    const corpus = JSON.stringify(buildCorpus(allEvents, allCommunities, documents, null));
    expect(corpus).not.toMatch(/Afi Publiée|Kodjo Réservé|bonjour@communaute-exemple|linkedin\.com/);
    // Les thématiques, publiques et sans donnée personnelle, servent la recherche.
    expect(corpus).toContain("Thématiques : Intelligence artificielle, No-code.");

    const schema: NotionSchema = { Nom: { type: "title" }, Résumé: { type: "rich_text" }, Date: { type: "date" }, Lieu: { type: "rich_text" } };
    const sent = JSON.stringify([eventToNotionProperties(stored, schema), eventToNotionBlocks(stored, allCommunities)]);
    expect(sent).toContain(stored.title);
    expect(sent).not.toMatch(/Afi Publiée|Kodjo Réservé|bonjour@communaute-exemple|linkedin\.com/);
  });

  it("garde hors de la projection publique tout ce qui n'est pas explicitement publié", async () => {
    const stored = { ...(await world.repo.getEvent("EVT-2026-0057"))!, speakers: SPEAKERS, participants: [{ name: "Yao Agbeko" }] };
    const shown = projectEvent(stored, "public");
    expect(JSON.stringify(shown)).not.toMatch(/Kodjo Réservé|Yao Agbeko/);
    expect(shown).toMatchObject({ notes: "", report: null });
  });
});

describe("espace de gestion et partage", () => {
  it("réserve le tableau de bord aux comptes", () => {
    expect(can(PUBLIC_ACTOR, "dashboard:read")).toBe(false);
    expect(can({ ...PUBLIC_ACTOR, role: "COMMUNITY_MANAGER" }, "dashboard:read")).toBe(true);
    expect(can({ ...PUBLIC_ACTOR, role: "ADMIN_IFT" }, "dashboard:read")).toBe(true);
  });

  it("compose le message de partage : titre, date, lieu, adresse de la page", () => {
    expect(shareText({ title: "Tech Meetup", date: "19 décembre 2026", time: "08:00 – 17:00", place: "Institut Français du Togo", url: "https://reperes.exemple.tg/evenements/tech-meetup" })).toBe(
      "Tech Meetup\n19 décembre 2026, 08:00 – 17:00 · Institut Français du Togo\nhttps://reperes.exemple.tg/evenements/tech-meetup",
    );
    expect(shareText({ title: "Atelier", date: "14 novembre 2026", url: "https://reperes.exemple.tg/evenements/atelier" })).toBe("Atelier\n14 novembre 2026\nhttps://reperes.exemple.tg/evenements/atelier");
  });
});
