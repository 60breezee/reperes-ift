import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { answerFromArchives } from "@/lib/ai/fallback";
import { buildCorpus, searchCorpus } from "@/lib/ai/retrieval";
import { POSTERS } from "@/lib/brand";
import { OFFICIAL_SPACES, SPACES } from "@/lib/labels";
import { createSeedSnapshot } from "@/lib/seed";
import { eventSchema } from "@/lib/schemas";
import { toEventView } from "@/lib/views";

const seed = createSeedSnapshot();
const TODAY = "2026-12-12";
const corpus = buildCorpus(seed.events, seed.communities, seed.documents);
const ask = (question: string) =>
  answerFromArchives({ question, hits: searchCorpus(question, corpus, 8), events: seed.events, communities: seed.communities, alerts: [], today: TODAY });

describe("données publiées de l'IFT", () => {
  it("ne contient que des événements, organisations et espaces vérifiés", () => {
    for (const e of seed.events) expect(() => eventSchema.parse(e)).not.toThrow();
    expect(seed.events).toHaveLength(11);
    expect(seed.communities.map((c) => c.name)).toEqual([
      "Les Pros de la Tech",
      "Notion Togo",
      "Association des Jeunes NoCodeurs",
      "Friends of Figma Lomé",
      "Forum Femmes et IA",
      "Togo Créatif",
      "Université de Lomé",
    ]);
    expect(seed.documents).toHaveLength(0);
    expect(seed.syncLogs).toHaveLength(0);
    expect(OFFICIAL_SPACES).toHaveLength(6);
  });

  it("n'invente ni chiffres, ni budgets, ni conventions, ni bilans", () => {
    for (const e of seed.events) {
      expect(e.expectedAttendees ?? null).toBeNull();
      expect(e.actualAttendees ?? null).toBeNull();
      expect(e.budgetFcfa ?? null).toBeNull();
      expect(e.report).toBeNull();
    }
    for (const c of seed.communities) {
      expect(c.memberCount ?? null).toBeNull();
      expect(c.contactEmail ?? null).toBeNull();
      expect(c.conventionStatus ?? null).toBeNull();
    }
    const raw = JSON.stringify(seed);
    for (const banned of ["FCFA", "Auditorium", "FEF Création", "Hackathon", "N° 2026", "démonstration"]) expect(raw).not.toContain(banned);
    expect(Object.values(SPACES).map((s) => s.label)).not.toContain("Auditorium");
  });

  it("reprend les informations officielles de la programmation", () => {
    const bySlug = new Map(seed.events.map((e) => [e.slug, e]));
    const tech = bySlug.get("tech-meet-up-innover-avec-l-intelligence-artificielle")!;
    expect([tech.startDate, tech.startTime, tech.endTime, tech.venue]).toEqual(["2026-12-19", "08:00", "17:00", "Institut Français du Togo"]);
    expect(toEventView(tech, seed.communities, []).dateTag).toBe("19 DÉC · 08:00 – 17:00");
    expect(tech.communityIds).toEqual(["com-lpt", "com-notion-togo"]);
    const deo = bySlug.get("rencontre-litteraire-avec-deotanta-daona")!;
    expect(deo.summary).toContain("Un Noël à Gbadago");
    expect(deo.space).toBe("mediatheque");
    const film = bySlug.get("intouchables")!;
    expect(film.title).toBe("Intouchables");
    expect(film.venue).toBe("");
    expect(bySlug.get("alumni-et-cadets")!.venue).toBe("Université de Kara");
    const seances = seed.events.filter((e) => e.slug.startsWith("festival-instant-togo-"));
    expect(seances.map((e) => [e.startTime, e.venue])).toEqual([
      ["16:00", "Espace Culturel Neva Eme, Tsévié"],
      ["17:00", "Maison des Arts et du Social, Adidogomé"],
      ["19:00", "Espace Culturel Neva Eme, Tsévié"],
      ["20:00", "Magic Mirrors, Institut Français du Togo"],
    ]);
  });

  it("associe une affiche officielle existante aux événements concernés", () => {
    for (const [slug, photo] of Object.entries(POSTERS)) {
      expect(seed.events.some((e) => e.slug === slug)).toBe(true);
      expect(existsSync(join(process.cwd(), "public", photo.src))).toBe(true);
    }
    expect(Object.keys(POSTERS)).toHaveLength(8);
  });
});

describe("Mémoire IA sur les données publiées", () => {
  it("liste l'agenda de décembre 2026", () => {
    const a = ask("Quels événements ont lieu en décembre 2026 ?");
    for (const t of ["Intouchables", "Alumni & Cadets", "TECH MEET UP", "DEOTANTA", "Circus Baobab"]) expect(a.answer).toContain(t);
    expect(a.answer).not.toContain("Design for Kids");
    expect(a.answer).toContain("08:00 – 17:00");
  });

  it("situe le Festival INSTANT Togo", () => {
    const a = ask("Où se déroule le Festival INSTANT Togo ?");
    for (const t of ["Tsévié", "Adidogomé", "Magic Mirrors"]) expect(a.answer).toContain(t);
    expect(a.citations).toHaveLength(4);
  });

  it("donne les capacités officielles des espaces", () => {
    const a = ask("Quelle est la capacité de la scène Jimi Hope ?");
    expect(a.answer).toContain("126 m²");
    expect(a.answer).toContain("1 000 debout");
    expect(a.citations[0]).toMatchObject({ type: "espace", id: "scene-jimi-hope" });
    expect(ask("Quelle est la capacité des espaces de l'IFT ?").answer).toContain("Salle bleue");
  });

  it("présente la médiathèque et ses événements", () => {
    const a = ask("Que propose la médiathèque ?");
    expect(a.answer).toContain("165 m²");
    expect(a.answer).toContain("DEOTANTA");
  });

  it("indique sans rien inventer qu'aucun chiffre ou convention n'est enregistré", () => {
    expect(ask("Combien de participants au Tech Meet Up ?").answer).toMatch(/Aucun chiffre de participants/);
    expect(ask("Quelles conventions sont à renouveler ?").answer).toMatch(/Aucune convention n'est enregistrée/);
    expect(ask("Quel budget pour le Festival INSTANT Togo ?").answer).not.toMatch(/FCFA/);
  });

  it("présente les organisations partenaires", () => {
    const a = ask("Quelles organisations partenaires accompagnent l'IFT ?");
    expect(a.answer).toContain("Notion Togo");
    expect(a.citations).toHaveLength(7);
  });
});
