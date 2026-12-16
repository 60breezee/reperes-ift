import { beforeEach, describe, expect, it, vi } from "vitest";
import { liveText, renumberCitations, tidyAnswer } from "@/lib/ai/citations";
import { monthEventHits, monthOfQuestion } from "@/lib/ai/month";
import { buildCorpus } from "@/lib/ai/retrieval";
import { MemoryRepository } from "@/lib/repository/memory";

const mocks = vi.hoisted(() => ({ streamText: vi.fn() }));
vi.mock("ai", async (importOriginal) => ({ ...(await importOriginal<typeof import("ai")>()), streamText: mocks.streamText }));

/** Simule un flux de texte découpé en petits morceaux. */
function fakeStream(answer: string) {
  async function* chunks() {
    for (let i = 0; i < answer.length; i += 7) yield answer.slice(i, i + 7);
  }
  return { textStream: chunks(), text: Promise.resolve(answer) };
}
vi.mock("@/lib/ai/model", () => ({ getLanguageModel: () => ({ model: {}, label: "test", provider: "xai" }) }));

import { ADMIN_ASK_ACCESS, askArchives as askScoped, askArchivesStream as streamScoped } from "@/lib/ai/service";

const askArchives = (repo: MemoryRepository, question: string) => askScoped(repo, question, ADMIN_ASK_ACCESS);
const askArchivesStream = (repo: MemoryRepository, question: string) => streamScoped(repo, question, ADMIN_ASK_ACCESS);

describe("renumérotation des renvois", () => {
  it("numérote les fiches dans l'ordre de leur première mention", () => {
    const r = renumberCitations("TECH MEET UP le 19 [5] ; Intouchables le 19 [2] ; encore le TECH MEET UP [5].", 8);
    expect(r.answer).toBe("TECH MEET UP le 19 [1] ; Intouchables le 19 [2] ; encore le TECH MEET UP [1].");
    expect(r.order).toEqual([5, 2]);
  });

  it("retire les renvois vers une fiche absente, sans laisser de [n] brut", () => {
    const r = renumberCitations("Festival le 12 décembre [8]. Alumni le 18 [3] [0] [9].", 7);
    expect(r.answer).toBe("Festival le 12 décembre. Alumni le 18 [1].");
    expect(r.order).toEqual([3]);
    expect(r.answer).not.toMatch(/\[(0|8|9)\]/);
  });

  it("éclate les renvois groupés et supprime les doublons", () => {
    const r = renumberCitations("Deux séances [4, 2, 4] et une rencontre [2].", 6);
    expect(r.answer).toBe("Deux séances [1][2] et une rencontre [2].");
    expect(r.order).toEqual([4, 2]);
  });

  it("garde dans la liste les fiches citées par le modèle sans renvoi dans le texte", () => {
    const r = renumberCitations("Deux événements [3].", 6, [3, 1, 99]);
    expect(r.order).toEqual([3, 1]);
    expect(r.answer).toBe("Deux événements [1].");
  });

  it("laisse intacte une réponse sans renvoi", () => {
    expect(renumberCitations("Aucune fiche ne répond.", 4)).toEqual({ answer: "Aucune fiche ne répond.", order: [] });
  });
});

describe("question sur un mois", () => {
  it("reconnaît le mois et l'année", () => {
    expect(monthOfQuestion("Quels événements ont lieu en décembre 2026 ?", "2026-12-13")).toBe("2026-12");
    expect(monthOfQuestion("Qu'y a-t-il en novembre ?", "2026-12-13")).toBe("2026-11");
    expect(monthOfQuestion("Que se passe-t-il ce mois ?", "2026-12-13")).toBe("2026-12");
    expect(monthOfQuestion("Qui organise le TECH MEET UP ?", "2026-12-13")).toBeNull();
  });
});

describe("recherche sourcée avec un modèle de génération", () => {
  let repo: MemoryRepository;
  beforeEach(async () => {
    repo = await new MemoryRepository({ now: () => new Date("2026-12-13T10:00:00.000Z") }).init();
    mocks.streamText.mockReset();
  });

  it("transmet toutes les fiches du mois et aligne les renvois sur la liste affichée", async () => {
    const events = (await repo.listEvents()).filter((e) => e.status !== "a-valider");
    const december = monthEventHits("décembre 2026", events, buildCorpus(events, [], []), "2026-12-13").map((h) => h.item.title);
    expect(december.length).toBeGreaterThanOrEqual(9);

    mocks.streamText.mockImplementation(({ prompt }: { prompt: string }) => {
      const positions = new Map<string, number>();
      for (const m of prompt.matchAll(/^\[(\d+)\] \(evenement\) (.+)$/gm)) positions.set(m[2], Number(m[1]));
      const answer = december.map((t) => t + " [" + positions.get(t) + "]").join(" ; ") + " ; fiche inconnue [99].";
      return fakeStream(answer);
    });

    const r = await askArchives(repo, "Quels événements ont lieu en décembre 2026 ?");
    expect(r.engine).toBe("ia");
    expect(r.citations.map((c) => c.title)).toEqual(december);
    expect(r.answer).not.toContain("[99]");
    const markers = [...r.answer.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1]));
    expect(markers).toEqual(december.map((_, i) => i + 1));
    // chaque renvoi pointe vers la fiche dont le titre précède le renvoi
    for (const n of markers) expect(r.answer).toContain(r.citations[n - 1].title + " [" + n + "]");
  });

  it("n'affiche que les fiches citées pour une question ciblée", async () => {
    mocks.streamText.mockImplementation(({ prompt }: { prompt: string }) => {
      const m = prompt.match(/^\[(\d+)\] \(evenement\) TECH MEET UP.*$/m);
      return fakeStream("Le TECH MEET UP est organisé par Les Pros de la Tech [" + m![1] + "].");
    });
    const r = await askArchives(repo, "Qui organise le TECH MEET UP ?");
    expect(r.answer).toContain("[1]");
    expect(r.citations).toHaveLength(1);
    expect(r.citations[0].title).toMatch(/TECH MEET UP/);
  });

  it("émet le texte au fil de l'eau sans renvoi brut, puis le résultat final renuméroté", async () => {
    mocks.streamText.mockImplementation(({ prompt }: { prompt: string }) => {
      const m = prompt.match(/^\[(\d+)\] \(evenement\) TECH MEET UP.*$/m);
      return fakeStream("Le TECH MEET UP a lieu le 19 décembre [" + m![1] + "], de 08:00 à 17:00.");
    });
    const events: { type: string; text?: string }[] = [];
    for await (const e of askArchivesStream(repo, "Quand a lieu le TECH MEET UP ?")) events.push(e);
    const deltas = events.filter((e) => e.type === "delta");
    expect(deltas.length).toBeGreaterThan(1);
    for (const d of deltas) expect(d.text).not.toMatch(/\[\d*\]?$|\[\d+\]/);
    expect(events.at(-1)?.type).toBe("result");
    expect((events.at(-1) as unknown as { result: { answer: string } }).result.answer).toContain("[1]");
  });

  it("bascule sur le moteur intégré si le fournisseur échoue", async () => {
    mocks.streamText.mockImplementation(() => ({
      textStream: (async function* () {
        yield "";
      })(),
      text: Promise.reject(new Error("indisponible")),
    }));
    const r = await askArchives(repo, "Qui organise le TECH MEET UP ?");
    expect(r.engine).toBe("modele");
    expect(r.warning).toMatch(/moteur intégré/);
    expect(r.answer.length).toBeGreaterThan(10);
  });
});

describe("texte affiché pendant la rédaction", () => {
  it("masque les renvois complets ou en cours d'écriture", () => {
    expect(liveText("Le TECH MEET UP [2] a lieu le 19 [")).toBe("Le TECH MEET UP a lieu le 19");
    expect(liveText("Deux séances [4, 2] puis [1")).toBe("Deux séances puis");
    expect(liveText("Texte sans renvoi.")).toBe("Texte sans renvoi.");
    expect(liveText("Crochet [fiche] conservé")).toBe("Crochet [fiche] conservé");
  });
});

describe("mise en forme des listes", () => {
  it("place les renvois en fin de ligne et resserre la liste", () => {
    const raw = "Les événements :\n\n[1] Rencontre littéraire, le 12.\n\n- [2][3] Festival, le 12.\n\nFin.";
    expect(tidyAnswer(raw)).toBe("Les événements :\n• Rencontre littéraire, le 12. [1]\n• Festival, le 12. [2][3]\n\nFin.");
    const r = renumberCitations(raw, 3);
    expect(r.answer).toBe("Les événements :\n• Rencontre littéraire, le 12. [1]\n• Festival, le 12. [2][3]\n\nFin.");
    expect(r.order).toEqual([1, 2, 3]);
  });

  it("supprime une rafale de renvois d'introduction déjà reprise dans la liste", () => {
    const raw = "Les événements, d'après les fiches [1][2][3][4] :\n- A [1].\n- B [2].\n- C [3].\n- D [4].";
    expect(tidyAnswer(raw)).toBe("Les événements, d'après les fiches :\n- A [1].\n- B [2].\n- C [3].\n- D [4].");
    const single = "Quatre fiches concordent [1][2][3][4].";
    expect(tidyAnswer(single)).toBe(single);
  });

  it("ne touche pas aux phrases dont le renvoi est déjà en fin de ligne", () => {
    const ok = "- Rencontre, le 12 [1].\n- Festival, le 12 [2].";
    expect(tidyAnswer(ok)).toBe(ok);
  });
});
