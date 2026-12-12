import { describe, expect, it } from "vitest";
import { getExpiringConventions } from "@/lib/alerts";
import { answerFromArchives, buildReportFromEvent, detectIngestionLinks, extractFromText } from "@/lib/ai/fallback";
import { buildCorpus, searchCorpus } from "@/lib/ai/retrieval";
import { askArchives, extractDocument, generateEventReport } from "@/lib/ai/service";
import { DEMO_COMMUNITIES, DEMO_DOCUMENTS, DEMO_EVENTS } from "@/lib/demo-data";
import { MemoryRepository } from "@/lib/repository/memory";
import { askRequestSchema, eventReportSchema, extractedDataSchema, extractRequestSchema } from "@/lib/schemas";

const corpus = buildCorpus(DEMO_EVENTS, DEMO_COMMUNITIES, DEMO_DOCUMENTS);
const alerts = getExpiringConventions(DEMO_COMMUNITIES, DEMO_DOCUMENTS, { today: "2026-12-12" });
const ask = (question: string) =>
  answerFromArchives({ question, hits: searchCorpus(question, corpus, 8), events: DEMO_EVENTS, alerts, today: "2026-12-12" });

describe("recherche sourcée", () => {
  it("retrouve les fiches pertinentes avec un extrait", () => {
    const hits = searchCorpus("festival cinéma togolais", corpus);
    expect(hits[0].item.id).toBe("EVT-2026-0034");
    expect(hits[0].snippet.length).toBeGreaterThan(20);
  });

  it("répond à la veille des conventions avec citations cliquables", () => {
    const r = ask("Quelles conventions arrivent à échéance ?");
    expect(r.answer).toMatch(/3 conventions arrivent à échéance/);
    expect(r.citations.map((c) => c.href)).toContain("/communautes/universite-de-lome");
  });

  it("additionne les participants et cite les événements", () => {
    const r = ask("Combien de participants aux ateliers numériques en 2026 ?");
    expect(r.answer).toMatch(/Au total/);
    expect(r.citations.length).toBeGreaterThan(0);
    expect(r.citations.every((c) => c.href.startsWith("/evenements/"))).toBe(true);
  });

  it("dit clairement quand rien ne correspond", () => {
    expect(ask("hippopotame quantique").answer).toMatch(/aucune fiche correspondante/);
  });

  it("répond sans clé configurée via le service", async () => {
    const repo = await new MemoryRepository().init();
    const r = await askArchives(repo, "Quels événements avec le Ciné-Club de Lomé ?");
    expect(r.engine).toBe("modele");
    expect(r.citations.some((c) => c.id === "com-cine-club" || c.id === "EVT-2026-0034")).toBe(true);
  });
});

describe("bilan post-événement", () => {
  it("produit un bilan conforme au schéma à partir des notes", () => {
    const event = DEMO_EVENTS.find((e) => e.id === "EVT-2026-0057")!;
    const report = buildReportFromEvent(event, DEMO_COMMUNITIES, new Date("2026-12-12T12:00:00Z"));
    expect(() => eventReportSchema.parse(report)).not.toThrow();
    expect(report.chiffresCles[0].valeur).toBe("356 (objectif : 300)");
    expect(report.axesAmelioration.join(" ")).toMatch(/Wi-Fi saturé/);
    expect(report.retombeesPartenaires.length).toBe(4);
  });

  it("enregistre le bilan dans la fiche", async () => {
    const repo = await new MemoryRepository().init();
    const out = await generateEventReport(repo, "EVT-2026-0102", true);
    expect(out.engine).toBe("modele");
    expect((await repo.getEvent("EVT-2026-0102"))?.report?.source).toBe("modele");
  });
});

describe("extraction structurée et ingestion", () => {
  it("extrait une convention complète", () => {
    const data = extractFromText(DEMO_DOCUMENTS[0].rawText);
    expect(() => extractedDataSchema.parse(data)).not.toThrow();
    expect(data.parties.map((p) => p.nom)).toEqual(["l'Institut Français du Togo", "Les Pros de la Tech"]);
    expect(data.dateSignature).toBe("2026-01-15");
    expect(data.periode).toEqual({ debut: "2026-02-01", fin: "2027-06-30" });
    expect(data.engagementsIft.length).toBe(3);
    expect(data.engagementsPartenaire.length).toBe(3);
    expect(data.moyens.map((m) => m.montantFcfa)).toEqual([450000, 300000]);
    expect(data.echeances[0]).toEqual({ date: "2026-03-15", libelle: "calendrier annuel des rencontres." });
    expect(data.pointsVigilance.join(" ")).toMatch(/résiliée/);
  });

  it("extrait un compte rendu de réunion", () => {
    const data = extractFromText(DEMO_DOCUMENTS.find((d) => d.id === "DOC-2026-021")!.rawText);
    expect(data.parties.length).toBe(4);
    expect(data.engagementsPartenaire.length).toBe(2);
    expect(data.echeances.map((e) => e.date)).toEqual(["2026-05-05", "2026-05-12"]);
    expect(data.pointsVigilance.join(" ")).toMatch(/Wi-Fi/);
  });

  it("relie un programme déposé à l'espace IFT et aux communautés détectés", () => {
    const text = "Programme — Atelier Notion pour les associations, samedi 23 janvier 2027 à la médiathèque, animé par Notion Togo et Les Pros de la Tech.";
    const d = detectIngestionLinks(text, extractFromText(text), DEMO_COMMUNITIES);
    expect(d.space).toBe("mediatheque");
    expect(d.communities.map((c) => c.id).sort()).toEqual(["com-lpt", "com-notion-togo"]);
    expect(d.category).toBe("numerique");
    expect(d.startDate).toBe("2027-01-23");
    expect(d.title).toBe("Atelier Notion pour les associations");
  });

  it("crée une fiche « À valider » et le document lié", async () => {
    const repo = await new MemoryRepository().init();
    const text =
      "Compte rendu — préparation du concert de la Scène Jimi Hope du 6 mars 2027 avec l'Orchestre des jeunes de Lomé. Budget : 1 500 000 FCFA.";
    const out = await extractDocument(repo, { text, createRecord: true, save: true });
    expect(out.createdEvent).toMatchObject({ status: "a-valider", space: "scene-jimi-hope", communityIds: ["com-orchestre"], startDate: "2027-03-06", category: "musique", budgetFcfa: 1500000 });
    expect(out.document?.eventId).toBe(out.createdEvent?.id);
    expect(out.document?.extractedData?.source).toBe("modele");
    expect((await repo.getStats()).eventsToValidate).toBe(1);
  });
});

describe("validation des requêtes", () => {
  it("rejette les entrées invalides", () => {
    expect(askRequestSchema.safeParse({ question: "a" }).success).toBe(false);
    expect(extractRequestSchema.safeParse({ text: "trop court" }).success).toBe(false);
    expect(extractRequestSchema.safeParse({ documentId: "DOC-2026-001" }).success).toBe(true);
  });
});
