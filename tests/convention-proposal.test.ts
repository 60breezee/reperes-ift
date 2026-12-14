import { describe, expect, it } from "vitest";
import { conventionFieldsFromExtraction, emptyConventionDraft } from "@/lib/convention-proposal";
import type { ExtractedData } from "@/lib/types";

function extracted(partial: Partial<ExtractedData> = {}): ExtractedData {
  return {
    objet: "",
    parties: [],
    dateSignature: null,
    periode: { debut: null, fin: null },
    engagementsIft: [],
    engagementsPartenaire: [],
    moyens: [],
    echeances: [],
    pointsVigilance: [],
    source: "ia",
    ...partial,
  };
}

describe("champs de convention proposés", () => {
  it("laisse vides les champs absents et n'invente pas de titre", () => {
    expect(conventionFieldsFromExtraction(extracted(), [])).toEqual(emptyConventionDraft());
    expect(conventionFieldsFromExtraction(extracted({ objet: "Document sans objet identifié" }), [{ id: "c1", name: "A" }, { id: "c2", name: "B" }])).toEqual(emptyConventionDraft());
    const ambiguous = conventionFieldsFromExtraction(extracted({ objet: "Convention de salle" }), [
      { id: "c1", name: "Les Pros de la Tech" },
      { id: "c2", name: "Notion Togo" },
    ]);
    expect(ambiguous.title).toBe("Convention de salle");
    expect(ambiguous.communityId).toBe("");
    expect(ambiguous.signedAt).toBe("");
    expect(ambiguous.endDate).toBe("");
    expect(ambiguous.summary).toBe("");
  });

  it("recopie uniquement les valeurs reconnues", () => {
    const draft = conventionFieldsFromExtraction(
      extracted({
        objet: "Convention de partenariat avec Les Pros de la Tech",
        dateSignature: "2026-01-15",
        periode: { debut: "2026-01-15", fin: "2027-01-14" },
        engagementsIft: [" Mettre la salle à disposition "],
        engagementsPartenaire: ["Assurer l'accueil du public"],
      }),
      [{ id: "com-lpt", name: "Les Pros de la Tech" }],
    );
    expect(draft.communityId).toBe("com-lpt");
    expect(draft.title).toBe("Convention de partenariat avec Les Pros de la Tech");
    expect(draft.signedAt).toBe("2026-01-15");
    expect(draft.endDate).toBe("2027-01-14");
    expect(draft.summary).toContain("Mettre la salle à disposition");
    expect(draft.summary).toContain("Assurer l'accueil du public");
    expect(draft.summary).not.toContain("FCFA");
  });

  it("écarte une date impossible ou une échéance qui précède la signature", () => {
    const draft = conventionFieldsFromExtraction(
      extracted({
        objet: "Convention annuelle",
        dateSignature: "2026-06-01",
        periode: { debut: "2026-01-01", fin: "2026-02-31" },
      }),
      [],
    );
    expect(draft.signedAt).toBe("2026-06-01");
    expect(draft.endDate).toBe("");
    const sameDay = conventionFieldsFromExtraction(extracted({ objet: "Convention annuelle", periode: { debut: "2026-03-01", fin: "2026-03-01" } }), []);
    expect(sameDay.endDate).toBe("");
  });
});
