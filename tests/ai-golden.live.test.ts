import { describe, expect, it } from "vitest";
import { normalize } from "@/lib/text";

/**
 * Questions de référence contre le modèle réel, via le site déployé (aucune clé sur la machine de test).
 * Lancement : REPERES_LIVE_URL=https://… npm run test:ai-live. Ignoré sinon.
 */
const BASE = process.env.REPERES_LIVE_URL?.replace(/\/$/, "");
/** Plafond de latence par question (réponse complète, réseau compris). */
const CEILING_MS = 15_000;

type Answer = { answer: string; citations: { title: string }[]; engine: string; warning?: string };

async function ask(question: string, engine: Answer["engine"] = "ia"): Promise<Answer> {
  const t0 = performance.now();
  const res = await fetch(BASE + "/api/ai/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question }) });
  const ms = performance.now() - t0;
  expect(res.status).toBe(200);
  const r = (await res.json()) as Answer;
  expect(r.engine, r.warning).toBe(engine);
  expect(ms, `latence ${Math.round(ms)} ms`).toBeLessThan(CEILING_MS);
  expect(r.answer).not.toMatch(/FCFA|F CFA|au nombre de 0/);
  return r;
}

describe.skipIf(!BASE)("questions de référence (modèle réel, site déployé)", () => {
  it("cite toutes les communautés partenaires", async () => {
    const r = await ask("Quelles communautés sont partenaires de l'IFT ?");
    for (const name of ["Les Pros de la Tech", "Notion Togo", "NoCodeurs", "Friends of Figma", "Forum Femmes et IA", "Togo Créatif", "Université de Lomé"])
      expect(normalize(r.answer)).toContain(normalize(name));
  }, 30_000);

  it("réserve les conventions à l'administration : le visiteur reçoit un refus du moteur intégré, sans renvoi", async () => {
    const r = await ask("Où en sont les conventions ?", "modele");
    expect(normalize(r.answer)).toMatch(/reservees a l administration/);
    expect(r.citations).toHaveLength(0);
  }, 30_000);

  it("compte les communautés tech sans y inclure Togo Créatif", async () => {
    const r = await ask("Combien de communautés tech sont partenaires de l'IFT ?");
    expect(r.answer).toMatch(/\b5\b|cinq/i);
  }, 30_000);

  it("énumère les événements de décembre 2026 avec des dates en toutes lettres", async () => {
    const r = await ask("Quels événements en décembre 2026 ?");
    for (const t of ["TECH MEET UP", "Intouchables", "Alumni"]) expect(normalize(r.answer)).toContain(normalize(t));
    expect(r.answer).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  }, 30_000);
});
