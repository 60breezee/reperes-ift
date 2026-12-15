import { describe, expect, it } from "vitest";
import { SEED_COMMUNITIES } from "@/lib/data/communities";
import { SEED_EVENTS } from "@/lib/data/events";
import { computeImpact } from "@/lib/impact";
import { renderImpactCsv } from "@/lib/impact-csv";
import type { Community, DocumentRecord, Event } from "@/lib/types";

const BANNED = ["FCFA", "F CFA", "budgetFcfa", "Données de démonstration", "Illustration", "Hackathon"];

function linesOf(csv: string): string[] {
  expect(csv.charCodeAt(0)).toBe(0xfeff);
  expect(csv.endsWith("\r\n")).toBe(true);
  expect(csv.replace(/\r\n/g, "")).not.toContain("\n");
  return csv.slice(1).trimEnd().split("\r\n");
}

describe("export CSV de l'impact", () => {
  it("reproduit les fiches réelles, sans effectif inventé", () => {
    const csv = renderImpactCsv(computeImpact(SEED_EVENTS, SEED_COMMUNITIES, []), SEED_EVENTS, SEED_COMMUNITIES);
    const lines = linesOf(csv);
    expect(lines[0]).toBe("Type;Date;Nom;Communautés;Participants;Compte rendu;Note d'impact;Événements;Événements avec participants relevés");
    expect(lines.every((line) => line.length > 0)).toBe(true);
    const kids = lines.find((line) => line.includes("Atelier Design for Kids"));
    expect(kids).toBe("Événement;2026-11-14;Atelier Design for Kids;Association des Jeunes NoCodeurs, Friends of Figma Lomé;;À documenter;;;");
    const pros = lines.find((line) => line.startsWith("Communauté;;Les Pros de la Tech;"));
    expect(pros).toBe("Communauté;;Les Pros de la Tech;;;;;1;0");
    for (const word of BANNED) expect(csv).not.toContain(word);
    expect(csv).not.toMatch(/;0;À documenter/);
  });

  it("inscrit les effectifs et les comptes rendus connus, et échappe le point-virgule", () => {
    const event: Event = {
      id: "E1",
      slug: "atelier",
      title: 'Atelier "données"; suite',
      category: "numerique",
      startDate: "2026-05-02",
      endDate: "2026-05-02",
      space: "mediatheque",
      venue: "",
      status: "termine",
      actualAttendees: 12,
      impactNote: "Deux projets lancés",
      summary: "",
      notes: "",
      report: null,
      communityIds: ["c1"],
      notionPageId: null,
      syncedAt: null,
    };
    const community: Community = { id: "c1", slug: "c", name: "Communauté; Nord", domain: "Numérique", description: "", eventsCount: 1, notionPageId: null };
    const document: DocumentRecord = { id: "d1", title: "Compte rendu", type: "compte-rendu", eventId: "E1", date: "2026-05-03", rawText: "Texte du compte rendu suffisamment long pour l'archive." };
    const csv = renderImpactCsv(computeImpact([event], [community], [document]), [event], [community]);
    const lines = linesOf(csv);
    expect(lines[1]).toBe('Événement;2026-05-02;"Atelier ""données""; suite";"Communauté; Nord";12;Documenté;Deux projets lancés;;');
    expect(lines.at(-1)).toBe('Communauté;;"Communauté; Nord";;12;;;1;1');
  });
});
