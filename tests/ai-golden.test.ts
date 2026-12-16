import { describe, expect, it } from "vitest";
import { buildOverview, listKinds, selectSources } from "@/lib/ai/context";
import { buildCorpus, searchCorpus } from "@/lib/ai/retrieval";
import { ADMIN_ASK_ACCESS, askArchives as askScoped } from "@/lib/ai/service";
import { MemoryRepository } from "@/lib/repository/memory";
import { normalize } from "@/lib/text";

/**
 * Questions de référence de la Mémoire IA (jeu de données réel du portail).
 * Moteur intégré (sans clé) : réponses déterministes et plafond de latence.
 * Le même jeu de questions tourne contre le modèle réel dans ai-golden.live.test.ts.
 */
const TODAY = "2026-12-13";
const LATENCY_MS = 1_500;

async function seededRepo() {
  return new MemoryRepository({ now: () => new Date(TODAY + "T10:00:00.000Z") }).init();
}

async function data() {
  const repo = await seededRepo();
  const [events, communities, documents, conventions, alerts] = await Promise.all([
    repo.listEvents(),
    repo.listCommunities(),
    repo.listDocuments(),
    repo.listConventions(),
    repo.getConventionAlerts({ today: TODAY }),
  ]);
  return { repo, events, communities, documents, conventions, alerts };
}

describe("contexte transmis au modèle", () => {
  it("détecte les questions de liste", () => {
    expect([...listKinds("Quelles communautés sont partenaires de l'IFT ?")]).toEqual(["communaute"]);
    expect([...listKinds("Où en sont les conventions ?")]).toEqual(["convention"]);
    expect(listKinds("Quand a lieu le TECH MEET UP ?").size).toBe(0);
  });

  it("transmet TOUTES les communautés pour une question sur les partenaires", async () => {
    const d = await data();
    const corpus = buildCorpus(d.events, d.communities, d.documents, d.conventions);
    const q = "Quelles communautés sont partenaires de l'IFT ?";
    const sources = selectSources(q, corpus, searchCorpus(q, corpus, 8), d.events, TODAY);
    const ids = new Set(sources.filter((s) => s.item.type === "communaute").map((s) => s.item.id));
    expect(ids.size).toBe(d.communities.length);
    expect(d.communities.length).toBe(7);
  });

  it("la vue d'ensemble donne les totaux exacts et distingue les communautés tech", async () => {
    const d = await data();
    const overview = buildOverview(d, TODAY);
    expect(overview).toContain("Communautés partenaires : 7 au total, dont 5 communautés tech.");
    expect(overview).toContain("Togo Créatif (Culture, partenaire hors tech)");
    expect(overview).toContain(`Événements : ${d.events.length} au total`);
    expect(overview).toMatch(/Conventions : aucune convention n'est encore enregistrée\./);
    expect(overview).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(overview).not.toMatch(/FCFA|F CFA/);
  });
});

describe("questions de référence (moteur intégré)", () => {
  const timed = async (question: string) => {
    const { repo } = await data();
    const t0 = performance.now();
    const r = await askScoped(repo, question, ADMIN_ASK_ACCESS);
    return { r, ms: performance.now() - t0 };
  };

  it("« Quelles communautés sont partenaires de l'IFT ? » les cite toutes", async () => {
    const { r, ms } = await timed("Quelles communautés sont partenaires de l'IFT ?");
    const { communities } = await data();
    for (const c of communities) expect(normalize(r.answer)).toContain(normalize(c.name));
    expect(ms).toBeLessThan(LATENCY_MS);
  });

  it("« Où en sont les conventions ? » répond sans « au nombre de 0 » et sans renvoi", async () => {
    const { r, ms } = await timed("Où en sont les conventions ?");
    expect(r.answer).toMatch(/Aucune convention/);
    expect(r.answer).not.toMatch(/au nombre de 0/);
    expect(r.citations).toHaveLength(0);
    expect(ms).toBeLessThan(LATENCY_MS);
  });

  it("« Quels événements en décembre 2026 ? » les énumère tous", async () => {
    const { r, ms } = await timed("Quels événements en décembre 2026 ?");
    const { events } = await data();
    const december = events.filter((e) => e.startDate.startsWith("2026-12") && e.status !== "annule");
    const lines = r.answer.split("\n").filter((l) => l.startsWith("• "));
    expect(lines.length).toBe(december.length);
    expect(r.answer).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(ms).toBeLessThan(LATENCY_MS);
  });

  it("« Quand a lieu le TECH MEET UP ? » donne la date en toutes lettres", async () => {
    const { r, ms } = await timed("Quand a lieu le TECH MEET UP ?");
    expect(r.answer).toMatch(/19 décembre 2026/);
    expect(r.citations.length).toBeGreaterThan(0);
    expect(ms).toBeLessThan(LATENCY_MS);
  });
});
