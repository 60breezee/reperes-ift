import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", async () => (await import("./helpers/session")).nextHeadersMock);

/**
 * Le modèle de langage externe est remplacé par un témoin qui enregistre tout ce qui lui est transmis :
 * ces essais vérifient ce qui sort du serveur, pas la qualité des réponses.
 */
const sent = vi.hoisted(() => ({ prompts: [] as string[], streamText: vi.fn(), generateText: vi.fn() }));
vi.mock("ai", async (importOriginal) => ({ ...(await importOriginal<typeof import("ai")>()), streamText: sent.streamText, generateText: sent.generateText }));
vi.mock("@/lib/ai/model", () => ({ getLanguageModel: () => ({ model: {}, label: "témoin", provider: "xai" }) }));

import * as aiAsk from "@/app/api/ai/ask/route";
import * as aiBilan from "@/app/api/ai/bilan/route";
import * as aiExtract from "@/app/api/ai/extract/route";
import * as conventionPropose from "@/app/api/conventions/propose/route";
import { CONFIDENTIAL_EXTRACTION_LOCAL, CONFIDENTIAL_KEPT_LOCAL, CONVENTION_TRANSFER_REQUIRED, CONVENTIONS_RESERVED } from "@/lib/ai/service";
import { actAs, auditTrail, createAccount, request, resetWorld, type Account, type World } from "./helpers/session";

const NOW = () => new Date("2026-12-16T09:00:00.000Z");
let world: World;
let admin: Account;
let manager: Account;

const EXTRACTED = {
  objet: "Convention de partenariat",
  parties: [],
  dateSignature: null,
  periode: { debut: null, fin: null },
  engagementsIft: [],
  engagementsPartenaire: [],
  moyens: [],
  echeances: [],
  pointsVigilance: [],
};

const CONVENTION_TEXT = /CONVENTION DE PARTENARIAT|450 000 FCFA|préavis de deux mois|CONV-2026|Convention Collectif Plume|Mise à disposition d'espaces et co-organisation/;
const PERSONAL = /Ama Koffi|ama\.koffi@exemple\.tg|Yao Agbeko|Essi Lawson/;

type Init = Parameters<typeof request>[1];
function as(account: Account | null, path: string, init?: Init) {
  actAs(account);
  return request(path, init, account);
}
const ask = async (account: Account | null, question: string) =>
  (await aiAsk.POST(as(account, "/api/ai/ask", { method: "POST", body: { question } }))).json();

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW() });
  process.env.REPERES_RATE_LIMIT = "off";
  sent.prompts.length = 0;
  sent.streamText.mockReset().mockImplementation(({ system, prompt }: { system: string; prompt: string }) => {
    // La question elle-même est mise à part : seul le contexte fourni par le serveur est examiné.
    sent.prompts.push(`${system}\n${prompt.split("\n\nQuestion : ")[0]}`);
    const answer = "Réponse du modèle externe [1].";
    return { textStream: (async function* () { yield answer; })(), text: Promise.resolve(answer) };
  });
  sent.generateText.mockReset().mockImplementation(async ({ system, prompt }: { system: string; prompt: string }) => {
    sent.prompts.push(`${system}\n${prompt}`);
    return { output: /bilan/i.test(system) ? { resume: "Bilan.", pointsForts: [], pointsAmelioration: [], recommandations: [], chiffresCles: [] } : EXTRACTED };
  });
  world = await resetWorld({ now: NOW });
  admin = await createAccount(world, "ADMIN_IFT");
  manager = await createAccount(world, "COMMUNITY_MANAGER", ["com-lpt"]);
  await world.repo.updateCommunity("com-lpt", { contactName: "Ama Koffi", contactEmail: "ama.koffi@exemple.tg" });
  await world.repo.updateEvent("EVT-2026-0057", { participants: [{ name: "Yao Agbeko" }, { name: "Essi Lawson" }] });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("ce que reçoit le modèle externe lors d'une recherche", () => {
  const QUESTIONS = [
    "Quels événements ont lieu en décembre 2026 ?",
    "Qui organise le TECH MEET UP ?",
    "Quelles communautés sont partenaires de l'IFT ?",
    "Quels engagements l'IFT a-t-il pris envers Les Pros de la Tech ?",
    "Que prévoit l'article 5 sur les moyens et le budget ?",
    "Qui est le référent des Pros de la Tech ?",
    "Combien de participants au Forum Numérique ?",
    "Que dit le compte rendu de préparation du Forum Numérique ?",
  ];

  it("ne contient jamais de convention, de document confidentiel ni de coordonnée, même pour l'administration", async () => {
    for (const question of QUESTIONS) await ask(admin, question);
    expect(sent.prompts.length).toBeGreaterThan(0);
    for (const prompt of sent.prompts) {
      expect(prompt).not.toMatch(CONVENTION_TEXT);
      expect(prompt).not.toMatch(PERSONAL);
      expect(prompt).not.toMatch(/\(convention\)/);
    }
  });

  it("traite une question sur les conventions sur le serveur, sans appel externe", async () => {
    for (const question of ["Où en sont les conventions ?", "Quelles conventions arrivent à échéance ?", "Que prévoit la convention des Pros de la Tech ?"]) {
      const body = await ask(admin, question);
      expect(body).toMatchObject({ engine: "modele", warning: CONFIDENTIAL_KEPT_LOCAL });
      expect(body.restricted).toBeUndefined();
      expect(body.citations.length).toBeGreaterThan(0);
    }
    expect(sent.streamText).not.toHaveBeenCalled();
  });

  it("se limite, pour un visiteur, aux informations publiques", async () => {
    for (const question of QUESTIONS) await ask(null, question);
    expect(sent.prompts.length).toBeGreaterThan(0);
    for (const prompt of sent.prompts) {
      expect(prompt).not.toMatch(CONVENTION_TEXT);
      expect(prompt).not.toMatch(PERSONAL);
      // Notes internes, comptes rendus internes, budgets et effectifs des communautés restent sur le serveur.
      expect(prompt).not.toMatch(/Wi-Fi saturé|8 mentors|devis de 350 000|Séance de dédicaces|4200000|4 200 000|1760|1 760/);
      expect(prompt).not.toMatch(/\((document|convention)\)/);
    }
    expect(sent.prompts.some((p) => p.includes("TECH MEET UP"))).toBe(true);
  });

  it("se limite, pour un responsable, à ses communautés", async () => {
    const plume = (await world.repo.getEvent("EVT-2026-0102"))!;
    for (const question of [...QUESTIONS, "Que s'est-il passé avec le Collectif Plume ?", `Combien de participants à « ${plume.title} » ?`]) await ask(manager, question);
    expect(sent.prompts.length).toBeGreaterThan(0);
    for (const prompt of sent.prompts) {
      expect(prompt).not.toMatch(CONVENTION_TEXT);
      expect(prompt).not.toMatch(PERSONAL);
      expect(prompt).not.toContain(plume.title);
      expect(prompt).not.toMatch(/Séance de dédicaces|Collectif Plume/);
    }
    // Ses propres comptes rendus internes, eux, font partie de son périmètre.
    expect(sent.prompts.some((p) => p.includes("Wi-Fi"))).toBe(true);
  });

  it("refuse la question sur les conventions avant toute lecture et tout appel externe", async () => {
    for (const who of [null, manager]) {
      const body = await ask(who, "Que prévoit la convention des Pros de la Tech ?");
      expect(body).toMatchObject({ answer: CONVENTIONS_RESERVED, restricted: true, citations: [] });
    }
    expect(sent.streamText).not.toHaveBeenCalled();
  });
});

describe("analyse d'un document confidentiel", () => {
  const extract = (account: Account | null, body: Record<string, unknown>) => aiExtract.POST(as(account, "/api/ai/extract", { method: "POST", body }));
  const JUSTIFICATION = "Vérification des échéances demandée par la direction.";

  it("reste sur le serveur sans autorisation explicite", async () => {
    for (const body of [
      { documentId: "DOC-2026-001" },
      { text: "Convention de partenariat entre l'IFT et un collectif : mise à disposition de la salle de conférence." },
      { text: "Note interne sensible sur un partenaire, à ne pas diffuser en dehors de la direction.", documentType: "fiche", visibility: "confidentiel" },
    ]) {
      const res = await extract(admin, body);
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({ engine: "modele", confidential: true, warning: CONFIDENTIAL_EXTRACTION_LOCAL });
    }
    expect(sent.generateText).not.toHaveBeenCalled();
    const trail = await auditTrail(world, { userId: admin.id, action: "ai.extract" });
    expect(trail).toHaveLength(3);
    for (const entry of trail) expect(entry.detail).toEqual({ moteur: "modele", confidentiel: true });
  });

  it("exige une autorisation cochée et une justification", async () => {
    expect((await extract(admin, { documentId: "DOC-2026-001", externalAi: { authorized: true, justification: "ok" } })).status).toBe(400);
    expect((await extract(admin, { documentId: "DOC-2026-001", externalAi: { authorized: false, justification: JUSTIFICATION } })).status).toBe(400);
    expect((await extract(admin, { documentId: "DOC-2026-001", externalAi: { authorized: true } })).status).toBe(400);
    expect(sent.generateText).not.toHaveBeenCalled();
  });

  it("n'est transmise au modèle externe qu'avec l'autorisation, et le journal en garde la justification", async () => {
    const res = await extract(admin, { documentId: "DOC-2026-001", externalAi: { authorized: true, justification: JUSTIFICATION } });
    expect(await res.json()).toMatchObject({ engine: "ia", confidential: true });
    expect(sent.generateText).toHaveBeenCalledTimes(1);
    expect(sent.prompts[0]).toMatch(/CONVENTION DE PARTENARIAT/);
    const [entry] = await auditTrail(world, { userId: admin.id, action: "ai.extract" });
    expect(entry).toMatchObject({ role: "ADMIN_IFT", resourceType: "document", resourceId: "DOC-2026-001", outcome: "succes" });
    expect(entry.detail).toEqual({ moteur: "ia", confidentiel: true, transfertExterne: true, justification: JUSTIFICATION });
  });

  it("ne demande aucune autorisation pour un document qui n'est pas confidentiel", async () => {
    const res = await extract(admin, { documentId: "DOC-2026-021" });
    expect(await res.json()).toMatchObject({ engine: "ia", confidential: false });
    expect(sent.generateText).toHaveBeenCalledTimes(1);
    expect((await auditTrail(world, { userId: admin.id, action: "ai.extract" }))[0].detail).toEqual({ moteur: "ia", confidentiel: false });
  });

  it("ne laisse pas un responsable faire sortir une convention, même avec une « autorisation »", async () => {
    const externalAi = { authorized: true, justification: JUSTIFICATION };
    expect((await extract(manager, { documentId: "DOC-2026-001", externalAi })).status).toBe(403);
    expect((await conventionPropose.POST(as(manager, "/api/conventions/propose", { method: "POST", body: { text: "Convention de partenariat. ".repeat(4), externalAi } }))).status).toBe(403);
    expect((await extract(null, { documentId: "DOC-2026-001", externalAi })).status).toBe(401);
    expect(sent.generateText).not.toHaveBeenCalled();
  });
});

describe("proposition de fiche convention", () => {
  const TEXT = "Convention de partenariat entre l'Institut français du Togo et Les Pros de la Tech, signée le 15 janvier 2026.";
  const propose = (body: Record<string, unknown>) => conventionPropose.POST(as(admin, "/api/conventions/propose", { method: "POST", body }));

  it("ne lit pas la convention avec le modèle externe sans autorisation", async () => {
    const res = await propose({ text: TEXT });
    expect(await res.json()).toMatchObject({ filled: false, warning: CONVENTION_TRANSFER_REQUIRED });
    expect(sent.generateText).not.toHaveBeenCalled();
    expect((await auditTrail(world, { action: "convention.propose" }))[0].detail).toEqual({ transfertExterne: false });
  });

  it("la lit avec autorisation et justification, consignées au journal", async () => {
    const res = await propose({ text: TEXT, externalAi: { authorized: true, justification: "Préremplir la fiche de suivi." } });
    expect((await res.json()).filled).toBe(true);
    expect(sent.generateText).toHaveBeenCalledTimes(1);
    expect((await auditTrail(world, { action: "convention.propose" }))[0]).toMatchObject({
      userId: admin.id,
      resourceType: "convention",
      detail: { transfertExterne: true, justification: "Préremplir la fiche de suivi." },
    });
    // Rien n'est enregistré : la proposition ne crée ni convention ni document.
    expect(await world.repo.listConventions()).toHaveLength(9);
  });
});

describe("bilan d'un événement", () => {
  it("ne joint au modèle externe ni document confidentiel, ni liste nominative", async () => {
    await world.repo.createDocument({ title: "Avenant confidentiel au forum", type: "convention", eventId: "EVT-2026-0057", communityId: "com-lpt", date: "2026-05-01", rawText: "Avenant : contribution exceptionnelle de 990 000 FCFA.", visibility: "confidentiel" });
    const res = await aiBilan.POST(as(admin, "/api/ai/bilan", { method: "POST", body: { eventId: "EVT-2026-0057", save: false } }));
    expect(res.status).toBe(200);
    expect(sent.generateText).toHaveBeenCalledTimes(1);
    expect(sent.prompts[0]).toContain("Compte rendu — réunion de préparation du Forum Numérique");
    expect(sent.prompts[0]).not.toMatch(/Avenant|990 000/);
    expect(sent.prompts[0]).not.toMatch(PERSONAL);
  });
});
