import { createFixtureSnapshot } from "./fixtures";
import { describe, expect, it } from "vitest";
import { getExpiringConventions } from "@/lib/alerts";
import { answerFromArchives, buildReportFromEvent, detectIngestionLinks, extractFromText } from "@/lib/ai/fallback";
import { buildCorpus, searchCorpus, snippetFor } from "@/lib/ai/retrieval";
import { ADMIN_ASK_ACCESS, askArchives, extractDocument, generateEventReport } from "@/lib/ai/service";
import { FIXTURE_COMMUNITIES, FIXTURE_CONVENTIONS, FIXTURE_DOCUMENTS, FIXTURE_EVENTS } from "./fixtures";
import { MemoryRepository } from "@/lib/repository/memory";
import { askRequestSchema, eventReportSchema, extractedDataSchema, extractRequestSchema } from "@/lib/schemas";

const corpus = buildCorpus(FIXTURE_EVENTS, FIXTURE_COMMUNITIES, FIXTURE_DOCUMENTS, FIXTURE_CONVENTIONS);
const alerts = getExpiringConventions(FIXTURE_CONVENTIONS, FIXTURE_COMMUNITIES, { today: "2026-12-12" });
const ask = (question: string) =>
  answerFromArchives({
    question,
    hits: searchCorpus(question, corpus, 8),
    events: FIXTURE_EVENTS,
    communities: FIXTURE_COMMUNITIES,
    conventions: FIXTURE_CONVENTIONS,
    documents: FIXTURE_DOCUMENTS,
    alerts,
    today: "2026-12-12",
  });

describe("recherche sourcée", () => {
  it("retrouve les fiches pertinentes avec un extrait", () => {
    const hits = searchCorpus("festival cinéma togolais", corpus);
    expect(hits[0].item.id).toBe("EVT-2026-0034");
    expect(hits[0].snippet.length).toBeGreaterThan(20);
  });

  it("répond à la veille des conventions avec citations cliquables", () => {
    const r = ask("Quelles conventions arrivent à échéance ?");
    expect(r.answer).toMatch(/3 conventions arrivent à échéance/);
    expect(r.citations.map((c) => c.href)).toContain("/conventions#CONV-2026-008");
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
    const repo = await new MemoryRepository({ seed: createFixtureSnapshot }).init();
    const r = await askArchives(repo, "Quels événements avec le Ciné-Club de Lomé ?", ADMIN_ASK_ACCESS);
    expect(r.engine).toBe("modele");
    expect(r.citations.some((c) => c.id === "com-cine-club" || c.id === "EVT-2026-0034")).toBe(true);
  });
});

describe("corrections Mémoire IA (audit V5)", () => {
  it("retrouve les événements de la Médiathèque malgré les mots « eu lieu »", () => {
    const r = ask("Quels événements ont eu lieu à la Médiathèque ?");
    const mediatheque = FIXTURE_EVENTS.filter((e) => e.space === "mediatheque").map((e) => e.id);
    const cited = r.citations.filter((c) => c.type === "evenement").map((c) => c.id);
    expect(cited.length).toBeGreaterThan(0);
    expect(cited.some((id) => mediatheque.includes(id))).toBe(true);
    expect(r.answer).not.toMatch(/aucune fiche correspondante/);
  });

  it("répond avec les participants attendus du TECH MEET UP nommé dans la question", () => {
    const r = ask("Combien de participants au TECH MEET UP ?");
    expect(r.answer).toMatch(/400 participants attendus/);
    expect(r.answer).toMatch(/TECH MEET UP/);
    expect(r.answer).not.toMatch(/390/);
    expect(r.citations.map((c) => c.id)).toEqual(["EVT-2026-0143"]);
  });

  it("ne coupe jamais un extrait au milieu d'un mot", () => {
    for (const q of ["rencontre littéraire médiathèque", "festival cinéma togolais", "convention partenariat", "intelligence artificielle", "participants"]) {
      for (const h of searchCorpus(q, buildCorpus(FIXTURE_EVENTS, FIXTURE_COMMUNITIES, FIXTURE_DOCUMENTS), 8)) {
        const core = h.snippet.replace(/^…/, "").replace(/…$/, "").trim();
        const at = h.item.text.indexOf(core);
        expect(at).toBeGreaterThanOrEqual(0);
        const before = h.item.text[at - 1];
        const after = h.item.text[at + core.length];
        const word = /[\p{L}\p{N}]/u;
        if (before && word.test(before)) expect(word.test(core[0])).toBe(false);
        if (after && word.test(after)) expect(word.test(core[core.length - 1])).toBe(false);
      }
    }
    const item = buildCorpus(FIXTURE_EVENTS, FIXTURE_COMMUNITIES, FIXTURE_DOCUMENTS).find((i) => i.text.includes("Rencontre littéraire"))!;
    expect(snippetFor(item, ["litteraire"]).replace(/^…/, "")).not.toMatch(/^[a-zé]{1,3}contre/);
  });
});

describe("questions suggérées de la page Recherche", () => {
  const eventsById = new Map(FIXTURE_EVENTS.map((e) => [e.id, e]));

  it("« Quelles conventions sont à renouveler ? » liste les conventions à échéance sous 60 jours", () => {
    const r = ask("Quelles conventions sont à renouveler ?");
    expect(r.answer).toMatch(/3 conventions arrivent à échéance/);
    expect(r.citations).toHaveLength(3);
    expect(r.citations.every((c) => c.type === "convention")).toBe(true);
  });

  it("« Quels événements avec le Ciné-Club de Lomé ? » cite les événements du Ciné-Club", () => {
    const r = ask("Quels événements avec le Ciné-Club de Lomé ?");
    const eventIds = r.citations.filter((c) => c.type === "evenement").map((c) => c.id);
    expect(eventIds.length).toBeGreaterThan(0);
    expect(eventIds.every((id) => eventsById.get(id)?.communityIds.includes("com-cine-club"))).toBe(true);
  });

  it("« Combien de participants aux rencontres numériques en 2026 ? » ne retient que la discipline numérique et un compteur exact", () => {
    const r = ask("Combien de participants aux rencontres numériques en 2026 ?");
    expect(r.citations.length).toBeGreaterThan(0);
    for (const c of r.citations) {
      const e = eventsById.get(c.id)!;
      expect(c.type).toBe("evenement");
      expect(e.category).toBe("numerique");
      expect(e.startDate.startsWith("2026")).toBe(true);
    }
    const listed = r.answer.split("\n").filter((l) => l.startsWith("• ")).length;
    const announced = Number(r.answer.match(/sur (\d+) événement/)?.[1]);
    expect(listed).toBe(r.citations.length);
    expect(announced).toBe(r.citations.length);
    expect(r.answer).not.toMatch(/littéraire|Cinéma Togolais/);
  });

  it("« Quels événements ont eu lieu à la Médiathèque ? » ne cite que des événements de la Médiathèque", () => {
    const r = ask("Quels événements ont eu lieu à la Médiathèque ?");
    expect(r.citations.length).toBeGreaterThan(0);
    for (const c of r.citations) {
      expect(c.type).toBe("evenement");
      expect(eventsById.get(c.id)?.space).toBe("mediatheque");
    }
    expect(r.citations.some((c) => c.type === "document" || c.type === "communaute")).toBe(false);
    const listed = r.answer.split("\n").filter((l) => l.startsWith("• ")).length;
    expect(listed).toBe(r.citations.length);
  });
});

describe("bilan post-événement", () => {
  it("rédige un bilan prévisionnel au présent ou au futur pour un événement à venir", () => {
    const event = FIXTURE_EVENTS.find((e) => e.id === "EVT-2026-0143")!;
    const report = buildReportFromEvent(event, FIXTURE_COMMUNITIES, new Date("2026-12-12T12:00:00Z"));
    const text = [report.syntheseExecutive, ...report.pointsForts, ...report.axesAmelioration].join(" ");
    expect(report.syntheseExecutive).toMatch(/est prévu le 19 décembre 2026/);
    expect(report.syntheseExecutive).toMatch(/400 participants sont attendus/);
    expect(text).not.toMatch(/s'est tenu|a réuni|réalisé|a été porté/);
    expect(() => eventReportSchema.parse(report)).not.toThrow();
  });

  it("produit un bilan conforme au schéma à partir des notes", () => {
    const event = FIXTURE_EVENTS.find((e) => e.id === "EVT-2026-0057")!;
    const report = buildReportFromEvent(event, FIXTURE_COMMUNITIES, new Date("2026-12-12T12:00:00Z"));
    expect(() => eventReportSchema.parse(report)).not.toThrow();
    expect(report.chiffresCles[0].valeur).toBe("356 (objectif : 300)");
    expect(report.axesAmelioration.join(" ")).toMatch(/Wi-Fi saturé/);
    expect(report.retombeesPartenaires.length).toBe(4);
  });

  it("enregistre le bilan dans la fiche", async () => {
    const repo = await new MemoryRepository({ seed: createFixtureSnapshot }).init();
    const out = await generateEventReport(repo, "EVT-2026-0102", true);
    expect(out.engine).toBe("modele");
    expect((await repo.getEvent("EVT-2026-0102"))?.report?.source).toBe("modele");
  });
});

describe("extraction structurée et ingestion", () => {
  it("extrait une convention complète", () => {
    const data = extractFromText(FIXTURE_DOCUMENTS[0].rawText);
    expect(() => extractedDataSchema.parse(data)).not.toThrow();
    expect(data.parties.map((p) => p.nom)).toEqual(["l'Institut Français du Togo", "Les Pros de la Tech"]);
    expect(data.dateSignature).toBe("2026-01-15");
    expect(data.periode).toEqual({ debut: "2026-02-01", fin: "2027-06-30" });
    expect(data.engagementsIft.length).toBe(3);
    expect(data.engagementsPartenaire.length).toBe(3);
    expect(data.moyens.map((m) => m.montant)).toEqual([450000, 300000]);
    expect(data.echeances[0]).toEqual({ date: "2026-03-15", libelle: "calendrier annuel des rencontres." });
    expect(data.pointsVigilance.join(" ")).toMatch(/résiliée/);
  });

  it("extrait un compte rendu de réunion", () => {
    const data = extractFromText(FIXTURE_DOCUMENTS.find((d) => d.id === "DOC-2026-021")!.rawText);
    expect(data.parties.length).toBe(4);
    expect(data.engagementsPartenaire.length).toBe(2);
    expect(data.echeances.map((e) => e.date)).toEqual(["2026-05-05", "2026-05-12"]);
    expect(data.pointsVigilance.join(" ")).toMatch(/Wi-Fi/);
  });

  it("relie un programme déposé à l'espace IFT et aux communautés détectés", () => {
    const text = "Programme — Atelier Notion pour les associations, samedi 23 janvier 2027 à la médiathèque, animé par Notion Togo et Les Pros de la Tech.";
    const d = detectIngestionLinks(text, extractFromText(text), FIXTURE_COMMUNITIES);
    expect(d.space).toBe("mediatheque");
    expect(d.communities.map((c) => c.id).sort()).toEqual(["com-lpt", "com-notion-togo"]);
    expect(d.category).toBe("numerique");
    expect(d.startDate).toBe("2027-01-23");
    expect(d.title).toBe("Atelier Notion pour les associations");
  });

  it("crée une fiche « À valider » et le document lié", async () => {
    const repo = await new MemoryRepository({ seed: createFixtureSnapshot }).init();
    const text =
      "Compte rendu — préparation du concert de la Scène Jimi Hope du 6 mars 2027 avec l'Orchestre des jeunes de Lomé. Budget : 1 500 000 FCFA.";
    const out = await extractDocument(repo, { text, createRecord: true, save: true });
    expect(out.createdEvent).toMatchObject({ status: "a-valider", space: "scene-jimi-hope", communityIds: ["com-orchestre"], startDate: "2027-03-06", category: "musique", budget: 1500000 });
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
